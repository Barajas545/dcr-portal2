# DCR Employee Portal 2

A static website for the crew and the office, over the **DCR Desktop 2 database** (Supabase).
It keeps the old portal's look and habits; the data, the sign-in and every rule live in the
database (row level security, triggers, functions). The website holds only the project URL, the
publishable key (phone reminders ask the push function for its public VAPID key). No secret is ever stored here.

Published at `https://portal.dcrframing.com` by GitHub Pages (`.github/workflows/pages.yml`
publishes `site/` only, after the tests pass). The design documents stay on the office PC: `docs/`
is ignored by git and never pushed, because this repository is public.

## Layout

```
site/                       published as is
  index.html                sign-in ("keep me signed in", ?next=, inactive accounts)
  change-password.html      where a temporary password goes first
  dashboard.html            home: search and the cards this role may open
  settings.html             name, phone, colour, theme, password, sign out
  board.html, project.html, search.html, logs.html, capture.html, report-journal.html
  timesheet.html            Time Sheet, desk (the form + the two-week calendar; phones go to the phone page)
  timesheet-mobile.html     Time Sheet, phone (?date= from DCR Agents' reminders; the job's street per day)
  timesheet-batch.html      Batch Entry (one entry for many employees, a result per row)
  timesheet-manager.html    Team Sheets (the week grid, overtime / weekend marks, CSV, sign-off, live)
  report-timecard.html      the printable weekly Time Card
  admin.html                Employees & crews (admin, manager): employees, account links, each lead's crew; the
                            Access tab (admins, Part 3): Sees prices, Estimator, Can upload to OneDrive per sign-in
  my-tasks.html             My Tasks (P3: your open tasks, ?task= from a reminder, updates, Mark complete)
  tasks-map.html            Tasks on Map (P3: Leaflet 1.9.4, a pin per job, New task here, moving a pin)
  css/styles.css            the old portal's styles plus the Portal 2 accent
  css/tasks.css             the task pieces My Tasks, the map and the project's Tasks tab share
  agents-console.html       DCR Agents 2 (P6, admins): the old web console - its shell and eight tab modules - over
                            the console relay (rpc console_request / console_get / console_cancel, Realtime)
  my-assistant.html         My Assistant (P6: one's own DCR assistant - today, tomorrow, the week, the chat, to-dos)
  assistant-admin.html      Assistants (P6, admins: who has one, the office reading the chat, the office's items)
  pm.html                   the Progress Chart (P5a: the old pm.html on Desktop 2's data - the status-to-milestone
                            map, a lane per estimate item, quotes and change orders for everyone without amounts
                            (Q11), item flags set by estimate editors and leads, a quote's follow-up, the money
                            tiles and quote_commitments only with prices AND financials; no ?id=: the picker)
  report-pm.html            the printable project status report (the worksite copy for anyone without prices)
  js/pm-chart.js            the chart engine both share (derive / layout / svg; pure)
  project.html              one project, with DCR Desktop 2's tabs in its order (Overview, Estimates, Takeoffs, Money
                            and Invoices with the financials switch only, Journal, Files, E-mail); Activity and Open
                            tasks beside the page, a bar at a phone's foot; "The project page's shell" below
  js/map/project-tabs.js    the tabs, their addresses and every word an old link may hold
  js/map/rights.js          who may do what, for hiding only; schema-check asks the database for the same 14 people
  js/map/shown-words.js     amounts typed into words: who hides them in which words, by which rule
  js/kept.js                every name the site writes to a browser's storage, and when it goes
  js/pages/layers.js, patience.js   the phone's Back over sheets; what a page says while a weak signal keeps it waiting
  js/pages/project-head.js  its header: status with Undo, picture, the client's line, call / text / directions, "⋯"
  js/pages/side-panel.js, thumb-bar.js, foot.js   the sections' frame (beside, over, the whole phone), the bar at a
                            phone's foot, and what stands at the foot (keyboard, bar, message)
  js/pages/project-log.js, js/map/activity-view.js, note-steps.js, js/pages/note-ticks.js   Activity: the days, the chips, the
                            box, the usual steps, ticks and to-dos
  js/pages/project-tasks.js, task-acts.js, task-edit.js, js/map/task-edit.js   Open tasks; change, hand over, delete (My Tasks too)
  js/map/merge.js           two people saved the same row: DCR Desktop 2's answers, held to its own cases
  js/pages/kept-words.js    typed words kept on the device: read back, shown once when they may not be sent any more
  js/pages/capture-bar.js   photo, video, voice note, site note: on Files, and behind "+" on every tab
  js/pages/menu.js          a menu at its button, a sheet at a phone's foot; the clipboard
  js/map/phone.js, project-links.js, keys.js   a client's numbers (DCR Desktop 2's own rule and cases), the full name and
                            Google Maps, the page's keys ("?" lists them)
  project.html tabs Estimates, Takeoffs   (P5a, view and print; Q12 reversed 2026-10-24 for estimates: an Estimator edits
                            them, see "The web estimate editor" below) the estimates and change orders in the office's
                            order, crew lines, item flags; Labor / Material / Total and the contract strip with prices
                            only; the takeoffs by group (a line's level, in the takeoff's group order - owner
                            2026-10-27) and, for older lines, category and sub-category (view and print only)
  report-estimate.html      the printed estimate / several with a GRAND TOTAL / a change order with its contract
                            figures; the worksite copy (no amount at all) for anyone without prices
  report-takeoff.html       the Material List (everyone; typed amounts masked) / the Material Quote with tax (prices)
  css/estimates.css         the Estimate and Takeoffs tabs (and the editor's sheets)
  js/pages/project-estimate-edit.js, est-sheet.js, js/repo/estimate-edit.js, js/map/estimate-edit.js
                            the web estimate and change-order editor (owner 2026-10-24), fetched only for an Estimator
                            (never in a phone's offline list)
  css/agents-console.css, css/console-print.css   the old console's styles, unchanged
  accounting.html           The Books (P5b, the financials switch): the old accountant's desk on Desktop 2's data -
                            the picture or the tiles, what needs doing, bills to pay (the check desk: payee, memo,
                            the amount capped at the approved amount still owed, the documents), pay by bank
                            transfer or card (the same panel: ACH / wire or card, the confirmation, no check number,
                            nobody to tell), payees to tell (payment_told), ready to enter in QuickBooks (a CSV built in the browser with the formula
                            guard, a BOM and CRLF - Q13: a MANUAL hand-off; mark_bills_entered with refused[] shown),
                            money in (the invoices' own marker), not ready and on whom, already entered (Undo)
  bill.html                 one bill, its paperwork and the decision (P5b): approve_bill with a REQUIRED pay method
                            (by check, in cash, either, by bank transfer - ACH or wire - or by card) (an admin, or a manager with the approve switch - an accountant never sees a working
                            approve button), set_bill_pay_method; the home page's approvals card links here (approvers)
  submit.html               the PUBLIC subcontractor form (P5c; BLUEPRINT 2.2.7: the only page nobody signs in to; no top
                            bar, no app, not indexed; phone first): invoice or change order, a job found by number, name,
                            street or town (open jobs only, five public fields), the details, the paperwork (one signed
                            upload into the private inbox subform-inbox - 25 MB, a photo, scan or PDF; "attached" copies it
                            under f/ - financials), a drawn signature, the declaration, a honeypot; everything goes
                            through js/repo/subform.js to DCR Desktop 2's Edge Function "subform" with its OWN client that
                            keeps no session (never the staff sign-in); a reference to quote on the phone at the end
  submissions.html          the review queue (P5c; money editors: an admin, or a manager or accountant with financials):
                            waiting / accepted / rejected, the paperwork and the signature through short signed links,
                            accept_submission (an invoice -> a bill NOT approved, billed against a quote or not; a change
                            order -> the job's change order) and reject_submission with a note, the version shown ("already
                            done" when somebody was faster); ?ref= from the office's e-mail; what became of each waiting
                            submission's e-mail (sub_submission_notices: "Nobody was e-mailed about this: ..." as the old
                            page said); an accepted invoice's bill as it is now; the home page's card with a badge
  leads.html                Sales Leads (P5c; admin, manager, accountant, view-only read - admin and manager write): the
                            category chips, open / converted / all, "contacted Nd ago" in company days, Contacted today,
                            Edit, Delete (versioned), Convert to project (rpc convert_lead: the project with the next
                            number and the lead linked in one step); a lead or field account is told it is the office's
  vehicles.html             the Vehicle Board (P5c; everyone reads, admin and manager write): oil changes due (by date
                            this month, or by miles), services due, registration / emissions / DOT due, every vehicle
                            (retired ones on request), the panel with open maintenance and history; schedule, complete
                            (rpc complete_vehicle_maintenance: today, the oil stamp, the mileage only forward), add and
                            edit a vehicle (never an insurance policy number - Q18); a service's material cost only with
                            the financials switch
  marketing.html            Marketing Tasks (P5c, Q17; the leads' readers and writers): Open / Completed / Not invoiced /
                            Not paid / All, grouped by project, Done / Invoiced / Paid marks (Done: the database stamps the
                            day); the price column, the totals and the price box only with the financials switch; a card
                            per task on a phone. In all three, words people typed that quote an amount read "(amount
                            hidden)" without the prices switch, and an edit form shows such a box masked and read only and
                            never sends it (js/map/masked-form.js; the project Overview's rule)
  css/lists.css             the three office lists' looks (the old pages' own blue, light and dark)
  estimates.html            Sales Estimates (P5c, Q10: the Sales estimates switch): the saved sales estimates and the
                            comps library (past projects with their photos); the trade cards (Deck; the others "coming
                            next", as in the old portal); benchmarks, ranges and past prices only with the prices switch
                            too; New / Add / Delete for a sales editor (an admin, or a manager with the switch)
  estimate-deck.html        the deck estimate wizard (P5c): project -> similar projects (scored comps) -> materials (the
                            product viewer) -> review (the estimator's rates) -> preliminary estimate (save, print);
                            photos with markup, CME drawings and voice notes with transcripts in sales-media; the money
                            only in sales_estimate_prices (never sent by someone without prices); read only for a reader
  materials-library.html    the Materials Library (P5c): division -> category -> sub-category, a product and its colors,
                            each with a picture gallery (the cover first); offered in the wizard (deck-materials.json is
                            only the fallback when the library is empty)
  cme.html, cme/            the Construction Modeling Engine (P5c), the old portal's drawing tool unchanged (cme/src) with
                            its two portal files rewritten (cme/boot.js: Portal 2's sign-in, the switch, no framing by
                            another site, a per-person per-estimate drawing library; cme/portal-bridge.js); opened over the
                            wizard by js/sales/cme-launcher.js, its PNG in sales-media, the drawing under the entry's "cme"
  js/sales/*.js             deck-engine.js (the wizard's arithmetic, pure), gallery.js (sales-media pictures, signed URLs),
                            photo-annotate.js (markup, the old editor), cme-launcher.js (the drawing overlay)
  js/console/*.js           the old console: shell.js (agents-console.js, its four network points through
                            bridge.js) and console-*.js (the eight tabs, byte for byte the old portal's);
                            bridge.js the module under them (supabase-js, Realtime); framed.js (no framing)
  js/config.js              DCR2_CONFIG (public values only) + the theme before first paint
  js/sb.js                  the one supabase-js client, its sign-in storage, me(), signIn/signOut
  js/common2.js             window.DCR2: dialogs, toasts, dates (America/Los_Angeles), money and
                            the amount mask, error sentences, requireAuth, the top bar, autosave
  js/live.js                Realtime: watch(table, filter, cb, opts), presence(view, opts), onPresence
                            (opts.lost: hear {type: "LOST"} when the channel goes, to pace one's own reads)
  js/money-mask.js          maskAmounts / fmtMoney, ported from Desktop 2 (shared test vectors)
  js/upload-queue2.js       IndexedDB custody + resumable uploads to Storage + the files row
  project.html tab Files    (Part 4, owner 2026-10-24 D9 / D10) "OneDrive project folder": the project's folder in the
                            owner's OneDrive through the broker (browse, open for every active person; upload to
                            Documents / Floor Plans for people with "Can upload to OneDrive"), then "Stored in DCR" (the
                            cloud rows, the capture bar's photos, videos and notes) - see "The Files tab's OneDrive part"
  js/repo/onedrive.js       the broker's client (the Edge Function "onedrive" of DCR Desktop 2: list, download,
                            upload_session, upload_done, ensure_folder, status, plans_for); LIVE (on since 2026-10-25);
                            ONEDRIVE_HOST, the one OneDrive host the site names (with project.html's connect-src)
  js/map/onedrive.js        the broker's name and path rules repeated for the page (pure; the same answers as its paths.ts)
  js/onedrive-upload.js     chunks straight from the browser to the upload URL (no sign-in header), resumable within the
                            page, kept in memory only (never the upload queue)
  js/pages/onedrive-selftest.js  the admin's OneDrive self-test on the test project A000T2 (loaded only when clicked)
  takeoff/                  the portal's own copy of takeoff-web at one commit (tools/vendor-takeoff.mjs; VERSION.json),
                            shown on phones and tablets by js/plan-frame.js (see "The takeoff app inside the portal")
  js/plan-frame.js          the full-screen frame of the takeoff copy (Close, the page under it held still, its worker first)
  js/takeoff-stores.js      the takeoff copy's own stores on this site (its drafts, kept copies), purged for a person who
                            may no longer open plans at all (a turned-off account, the broker's 403 with the profile
                            saying so; never lost prices)
  js/map/plans.js, js/pages/plan-buttons.js  the plan buttons (owner 2026-10-26): takeoff-web's link, the 📐 button, the
                            Floor Plans card's rule (pure); the slots of Search and the project header filled from one
                            plans_for call (see "The plan buttons and the Floor Plans card")
  js/timesheet-pdf.js       the timesheet PDF in the DCR paper form (jsPDF 2.5.2 + AutoTable 3.8.4 from
                            jsDelivr, exact versions with integrity hashes; only the two Time Sheet pages
                            name them in their script-src)
  js/install.js, js/push2.js, sw.js, manifest.json, icons/
  js/shell/*.js             the scripts of the four pages above
  js/repo/*.js              data modules (the only code that talks to the database)
  js/repo/list-names.js     the names for the lists a page fetches later, also in a page that was open before a publish
  js/map/*.js               Desktop 2 rows <-> the shapes the old pages use (pure)
  js/pages/*.js             the project pages' screens
  js/repo/photo.js, js/map/photo.js  the shoot schedule's data layer (the photographer screen program, P3; DCR Desktop 2
                            migration 20261110000100_photo_schedule, its docs/PHOTO-SCHEDULE.md): the mirror of DCR Agents
                            2's photo plans, the change queue (preview; request with the plan rev read and a client key
                            stable per device and per attempt - the device keeps an attempt's digest, never the words
                            typed in it, and drops anything else in that list as soon as it reads it, at each read of
                            the schedule and at every signed-in load of Home and the shoot page, before they ask who
                            may read it; every sign-out drops the list (sb.js SIGN_OUT_KEYS); cancel), the photo team
                            through set_photo_team only, the
                            office computer's line, the Realtime watch; the Agenda, the Month grid, the chips, the Move
                            sheet's choices and every code in words - the shift rule is the database's, never worked out
                            here; shootForTask (a My Tasks task's shoot, photo_shoots.task_id)
  shoots.html, css/shoots.css, js/pages/shoots.js, js/map/shoots.js  the shoot schedule (P3; owner decisions 2026-11-09):
                            Agenda / By job / Month, phone first (a shoot full screen) and a desk layout (the list left,
                            the shoot right); the office computer's state when it is not running; ?shoot= (DCR Agents 2's
                            reminders), ?plan=, ?task=; a shoot's sheet (day and grace, the anchor in words, chips, the
                            brief's safe fields, history, my changes waiting with Cancel, my recent ones); Move... (always
                            Only this shoot / This shoot and the later ones / The job date moved, the preview of EVERY
                            shoot that moves, what stays and why, what is skipped, the series re-planned, the office's
                            approval; Apply with the rev read; a PT409 shows the new preview; a watch read redraws the
                            open sheet and Apply asks the preview once more, so what is sent is what is listed), Mark
                            done..., Undo...; marketing reads only; the answers named, and kept per account so one that
                            came while the page was closed is still told ("Not done - see why" on the row). The top bar's
                            entry and Home's card for admins and the photo team (a hint kept per account: common2.js
                            showsShoots); My Tasks' "Open in shoot schedule"; the Access tab's Photo team (admin.js,
                            map/access.js photo*: set_photo_team at the version each line's edit began from - a line
                            changed since is put back and said, never saved over). The job's place and the files icon
                            (the owner's request of 2026-11-16, step 1; DCR Desktop 2 docs/PHOTO-SHOOT-EDITS.md §1.4,
                            §1.6): the plans' jobs read live with the schedule (repo/projects.js places - never kept,
                            never mirrored); the sheet's place block (the job's 64 px picture, the address as a Google
                            Maps link in a new tab) and By job's header (48 px picture, the address line); the rows' and
                            the sheet's files icon (map/shoots.js filesIcon: photos and videos in OneDrive, from the
                            shoot folders' rollups - repo/photo-files.js folderStates, the counts and states only; the
                            up-arrow only while files wait; a problem the Ready for marketing list holds - marketing's
                            culls - no warning, a folder gone one; the glyphs and the arrow muted, or the warning colour
                            for a problem, the counts in the text colour: SE §1.6 "The rule, final", DCR Desktop 2's
                            files_mark and list_holds word for word - a test runs both on the same rollups, list rows
                            and hand-ins, and holds the contract's examples line for line, when DCR_DESKTOP2_DIR names
                            it). Adding, removing and bringing back shoots (step 2, SE §2; migration 20261116000100;
                            cache v10): "Add a shoot" in the top bar and By job's header while the office computer runs
                            DCR Agents 2 2.4.0 (photo_pc_status' edits, followed without a reload); the Add sheet (the
                            job, the name, the day, "Was it already shot?" for today - Yes picked ahead only for the
                            plan's photographer); "Remove from the schedule…" (the last action, a danger ghost) and
                            "Bring back…" in Move…'s place for a removed shoot, each with its sheet; my adds waiting in
                            "Waiting for the office computer" with Cancel; an add of mine applied here opens its shoot,
                            its Files in view (tests/p10-photo-edits-pages.test.mjs, the walks' step 2)
  js/shoot-pictures.js      the jobs' pictures on the shoot schedule: never a signed link in an img - each picture's
                            bytes fetched once per file id from a fresh signed link and shown as a blob: URL for the
                            page's life (the page stays open on site for hours); only the ones the page draws (By job's,
                            the open sheet's); one refused or no picture never asked for again, one with no link or no
                            signal after 10 minutes; a picture that fails to draw the neutral tile
  js/repo/photo-files.js, js/map/photo-files.js, js/map/photo-words.js, js/pages/shoots-files.js  the photo files (the
                            photographer screen program, P5b; DCR Desktop 2 migration 20261111000100_photo_files, its
                            function gdrive and docs/PHOTO-FILES.md): a shoot's Files section - ONE read,
                            photo_drive_status, put into the contract's words by its choosers (ported from DCR Desktop 2's
                            tools/photo_lines and held to the shared cases tests/vectors/photo_files_cases.json, a byte
                            copy), Open the folder only with can.open_folder, Check again (gdrive check, never by itself;
                            also on a gone folder's line), Use what's in Drive (never while the root or the shoot folder
                            is gone: that line stands alone), Mark done... bringing a skipped shoot with files back (while
                            its done waits for the office computer the line says so - completion.done_sent - and no second
                            Mark done... is offered); the fourth view
                            Ready for marketing (?view=ready, ?ready=<id> - the push notice's link; photo_ready_list's cards,
                            I'm on it, Posted..., Not for posting..., Take it over..., Not posted yet / Back on the list -
                            asked first when they clear what marketing wrote, Keep it the default -, each a compare-and-set
                            on the state shown); Realtime as "read again" triggers only, the push
                            drained once per (row, ready_at); the Access tab's share_sync; Home's Ready badge. No photo
                            files table is ever read (Drive's own names stay in the tables, R9-L1). photo-words.js is
                            GENERATED by tools/photo-words.mjs from the cases
tests/                      node --test (pure modules, the demo engine, the site guard)
tools/devserve.mjs          the local demo server (development only)
tools/fake/                 the demo database (development only, never published)
tools/check-pages.mjs       a headless look at the demo site (sign-in rules, service worker, queue)
tools/e2e-demo.mjs          the end-to-end walk of every P1 flow in the demo, with screenshots, then the P2 walk
tools/e2e-p2.mjs            the P2 timesheet pages (every role, phone and desk, light and dark); e2e-demo runs it
tools/e2e-p3.mjs            the P3 task pages (every role, phone and desk, light and dark); e2e-demo runs it
tools/e2e-p6.mjs            the P6 pages: the console, My Assistant, Assistants (every role, phone and desk, light
                            and dark); e2e-demo runs it
tools/e2e-aa.mjs            an admin's assistant that reads the company's records: the switch and the look-up log, the
                            tables and the cards to tap (phone and desk, light and dark), a hostile answer, a field
                            person's page unchanged
tools/e2e-p5a-est.mjs       the P5a Estimate and Takeoffs tabs and the printed estimate, change order, material list
                            and quote, and search for an item named with an amount (admin, managers with and without
                            prices, accountant, lead, field, view-only; phone and desk, light and dark, the print
                            preview; every amount the admin sees is looked for in the no-prices pages' HTML);
                            e2e-demo runs it (--p5est)
tools/e2e-p7-est.mjs        the web estimate editor (owner 2026-10-24): the quantities-only Estimator on a 375 px phone
                            and a desk (no amount, no price box, the full-screen sheet with Save in view, a quantity
                            saved, amount words refused before sending, the approved lock, a locked word, a new change
                            order, a new group - a name only, Empty on its card -, an item in it, the group renamed,
                            an empty group deleted, an item name of two lines), an Estimator with prices (the live total,
                            someone else's save and the conflict panel), a manager without the switch and a lead read
                            only (the editor's code never downloaded); est7_*.png
tools/e2e-p5a-pm.mjs        the P5a Progress Chart and its report (every role, phone and desk, light and dark);
                            e2e-demo runs it (--p5pm)
tools/e2e-p5b-books.mjs     the P5b books: The Books, the bill page, the approvals card (admin, a manager with approve,
                            a manager without, accountant, lead, field, view-only; phone and desk, light and dark;
                            acceptance checks 2, 3 and 5); e2e-demo runs it (--p5books); the demo approver is
                            approver@demo.test
tools/e2e-p5b-ledger.mjs    the P5b ledger: Expenses & receipts, the project's Money and Invoices tabs, the printed
                            expense report (every role; phone and desk, light and dark); e2e-demo runs it (--p5ledger)
tools/e2e-p5c-sub.mjs       the P5c subcontractor form signed out on a phone (search, refusals, honeypot, the paperwork,
                            the reference) and its review for every role (accept, "already done", reject, the change
                            order; acceptance checks 4 and 5; phone and desk, light and dark); e2e-demo runs it (--p5sub)
tools/fake/p7-onedrive.js   Part 4: the OneDrive broker's stand-in and a made-up OneDrive behind it (demo only; the OneDrive
                            host is answered in the page's fetch / XMLHttpRequest: nothing reaches Microsoft)
tools/e2e-p7-onedrive.mjs   the Files tab's OneDrive part as every role (what is hidden, who may upload, a lead's upload
                            from a phone, opening a file, Make the folder, the admin's self-test; phone and desk, light
                            and dark)
tools/e2e-p7-plans.mjs      the plan buttons and the Floor Plans card: Search and the project header as a field person
                            and an admin, the card per role, the takeoff folder switched off (phone and desk, light and dark);
                            a tablet with the REAL vendored takeoff app in the frame: open, edit, save, sent, copy (4b),
                            the review round's walks - office and desktop saves, an identical re-save, two tabs, Close
                            during a send, the per-person drafts (4d) - prices without the upload switch (4c), and a
                            field person and a view-only person opening a plan with no save offered (4d (vi), D1/D4)
tools/vendor-takeoff.mjs    the takeoff copy at site/takeoff/ from one takeoff-web commit (see "The takeoff app inside the portal")
tools/e2e-boot1.mjs         a takeoff page that never starts (IM step 5, the v38 re-review's BOOT-1), in the frame: a mixed copy with takeoff-web's own line says OLD_APP at once (--old-app), one without
                            it NOT_STARTED a few seconds after it loaded (--not-started); a whole copy (--whole) and
                            site/takeoff/ open as before, also with js/main.js (or a deep module) held back 7 s at the
                            server: slow, never taken for a page that never started; site/takeoff/'s js/main.js served
                            marking its first line and then throwing: NOT_STARTED (the mark is never a slow app);
                            its temp copies: tools/vendor-takeoff.mjs --out (the recipe in the tool's header)
tools/schema-check-p7-onedrive.mjs  the same modules through DCR Desktop 2's OWN broker (handler.ts with its fake Graph) and
                            the REAL migrations (20261028000200_onedrive): drift, gates, the files row, plans_for once the
                            broker has it (schema-check runs it)
tools/schema-check-p5c-sub.mjs  the same on the REAL rules: repo/subform.js through DCR Desktop 2's own subform handler
                            and SQL, repo/submissions.js as every role, on PGlite with every migration (schema-check runs it)
tools/e2e-p5c-sales.mjs     the P5c sales walk: who (the Sales estimates switch, the prices switch, a sales editor or a
                            reader), a deck estimate from scratch (a photo, its markup, a CME drawing saved and saved
                            again, the reference, the materials and the viewer, the rates, step 5 saved with its money
                            apart, print), a 409, the library (phone and desk, light and dark); e2e-demo runs it (--p5sales)
tools/schema-check-p5c-sales.mjs  the same module on the REAL rules (M5c): every column, who reads and writes, the prices
                            rows' versioned PATCH, the "cad" rule, sales-media's names and its one replace (schema-check)
tools/e2e-p5c-lists.mjs     the P5c office lists: Leads, the Vehicle Board, Marketing Tasks and the home page's cards for
                            every role (admin, manager, accountant, lead, field, view-only, the demo approver); a lead
                            added with HTML in its name, edited, contacted, converted and deleted; a service completed
                            as an oil change with its cost; a vehicle retired; a task done and priced; no cost or price
                            without financials; a manager without prices edits a task whose words quote an amount (masked,
                            read only, kept); phone and desk, light and dark (lists_*.png); e2e-demo runs it (--p5lists)
tools/schema-check-p5c-lists.mjs  the same on the REAL rules (M5c): repo/leads.js, repo/vehicles.js, repo/marketing.js as
                            every role on PGlite with every migration, convert_lead and complete_vehicle_maintenance as
                            Portal 2 calls them, P5 check 5, and the demo's columns against the real ones (schema-check)
tools/pglite-serve.mjs      PGLITE mode: the site with every page's supabase-js calls replayed on PGlite loaded with
                            every DCR Desktop 2 migration, as the signed-in person (tools/fake/pglite-client.js is
                            the page side); made-up people <role>@e2e.test, password pglite-<role>-2026
tools/e2e-p5b-pglite.mjs    every P5b page as every role on pglite-serve (the REAL database rules: acceptance checks 2,
                            3 and 5 through the pages, refusals by HTTP status); e2e-demo runs it when PGLITE_DIR is set
tools/e2e-p5c-pglite.mjs    every P5c page as every role (and signed out: submit.html) on pglite-serve in P5c mode
                            (tools/pglite-p5c.mjs: the demo's made-up lists and sales rows loaded into the REAL M5c
                            tables - drift stops it -, DCR Desktop 2's own subform function as the service role, the
                            signed upload): acceptance checks 4 and 5, accept -> a bill waiting for approval in The
                            Books, the notices for DCR Agents 2; e2e-demo runs it when PGLITE_DIR is set
tools/schema-check.mjs      Portal 2's own modules against the REAL database rules (PGlite); tools/schema-pm.mjs
                            is its Progress Chart part, tools/schema-check-p5a-est.mjs its estimates part (with
                            20261029000200: the takeoffs' group order), tools/schema-check-p7-est.mjs the web
                            estimate editor's (migration 20261028000100: every refusal, no money without prices; with
                            20261029000100: the empty groups) and
                            tools/schema-p5a-sweep.mjs the P5 acceptance check 1 as a sweep of raw REST answers (every
                            price / money table, quotes, the print RPCs, search) per role, plus check 5 for M5a's log lines
tools/fake/p10-photo.js     the shoot schedule in the demo database (the migration's tables, rules, codes and sentences; its
                            shift rule ported for the demo's previews and held to the shared case file; a made-up DCR
                            server that takes and applies changes: new -> taken -> applied | refused)
tools/schema-check-p10-photo.mjs  repo/photo.js and map/photo.js on the REAL migration as every role (two photographers,
                            marketing, people on no team, the agents account), the mirror seeded through the agents RPCs
                            from the demo's own plans, the demo's previews equal to the database's, the pages' parts (a
                            task's shoot, the Access tab's Photo team payloads), drift (schema-check runs it)
tools/e2e-p10-photo.mjs     the shoot schedule in headless Chrome on the demo: every person (the admin, the photographer,
                            marketing, a lead on no team) on a phone and on a desk, light and dark, every screen audited
                            (nothing scrolls sideways at 375 px, tap targets of 40 px on a phone, WCAG AA contrast, the
                            focus shown at every Tab stop, the sheets keep the keyboard, close with Escape and give the
                            focus back); the three choices each applied by the demo's office computer and equal to their
                            preview, a Firm job date, PT409, Undo, Mark done, Cancel, the office computer off (its answer
                            held while a sheet is open), ?shoot= links; the Access tab's Photo team with a "changed" conflict
tools/e2e-p10-photo-pglite.mjs  one pass of that walk on pglite-serve (the REAL migration 20261110000100): the team set
                            through set_photo_team, a made-up mirror through agents_photo_mirror, and the office computer
                            played by this script with the agents RPCs (feed, take, the plan mirrored again, done)
tools/photo-words.mjs       writes site/js/map/photo-words.js from the shared cases (--check: exit 1 when it is not theirs)
tools/fake/p10-photo-files.js  the photo files in the demo database (the three tables, photo_drive_status with the ready
                            rule, completion code and files_state ported and held to the cases, photo_ready_list,
                            photo_marketing_act's every rule, photo_upload_use_drive, a gdrive stand-in, the ready check;
                            made-up shoots in every Files state and a Ready list)
tools/schema-check-p10-photo-files.mjs  repo/photo-files.js and map/photo-files.js on the REAL migration 20261111000100: the
                            arguments, the words of every code, a world made as the apps make it (the mirror, the root
                            and a PC through gdrive's own SQL, a hand-in sealed and confirmed) read at each step, who
                            reads, the Ready list's whole lifecycle, a skipped shoot brought back, drift (schema-check runs it)
tools/pglite-p10-photo-files.mjs  pglite-serve's {photoFiles: true}: the "gdrive" function is DCR Desktop 2's OWN handler.ts
                            over that database with its fake Google Drive (imported from DCR_DESKTOP2_DIR, never copied)
tools/e2e-p10-photo-files.mjs   the photo files in headless Chrome on the demo, phone first then a desk, every screen audited:
                            marketing's Ready view (Home's badge, I'm on it, Posted..., the Done tab, Take it over...,
                            ?ready=), the Files section (Check again), the photographer's lines and a skipped shoot
                            brought back, the admin's share_sync
tools/e2e-p10-photo-files-pglite.mjs  one pass on pglite-serve with the REAL migration and the REAL gdrive handler: Check
                            again walking the fake Drive (uploading, then confirmed), the shoot made done by the mirror and
                            sent to marketing once, the card acted on, the Access tab's share_sync sharing the folder
tools/publish-check.mjs     what pushing a branch to main would publish, read for a numbered street address: every
                            commit as pushed one by one (what one adds and a later one removes is still published by
                            the one that added it), or --squash one squashed commit of the range; each message and run
                            of added lines also read with its line breaks folded (a wrapped address or picture); a phone
                            number without a 555 and a job number other than A000*, A267 and A9xx too; a
                            picture file let through by its made-up name said in the report; read-only
tools/ready.mjs             all eight groups of tests on an LF copy of the exact commit -> .ready/<commit>.json (green only
                            when every group ran and passed)
tools/publish.mjs           says whether a commit may go live (one commit on what is live, green, a new cache name, nothing
                            private in it); pushes it only with --push, on the owner's yes
tools/e2e-pp1.mjs           the project page's shell: tabs, sections, Activity and Open tasks (two people at once, words kept over a killed
                            page, a right taken away), My Tasks, the bar, the header and the keys on a phone, a tablet
                            and two computers' widths, every old address for six people, the phone's Back, a line that does not answer (also just after a publish), signing in and out
tools/schema-check-pp1.mjs  who may do what: the page's table against app.can_edit for 14 people, and every kind of task and note
                            changed, ticked, handed over and deleted by each of them (schema-check runs it)
tools/pglite-rest.mjs       the supabase-js subset answered by PGlite as the Data API would
tools/cdp.mjs               the small Chrome DevTools driver the two browser tools share
```

## Run it locally with made-up data

```
node tools/devserve.mjs          # http://127.0.0.1:8792/
```

The dev server serves `site/` and swaps the supabase-js library for an in-browser imitation of the
database with about 300 made-up projects (`tools/fake`). Nothing is sent to Supabase, and the
address search of Site Photos is answered from made-up towns (nothing goes to OpenStreetMap either).
Sign in with any demo account from the orange **DEMO** button (any password except `wrong`):
`admin@`, `manager@` (no prices: the owner's Q1), `manager2@` (prices switched on), `accountant@`,
`lead@`, `field@`, `viewer@`, `agents@` (refused), `inactive@` (refused), `newhire@` (temporary
password), `estimator@` (Robin Estimator: a manager with the Estimator switch and no prices, Part 3), all
`@demo.test`. For the tasks the demo has two dozen made-up tasks over the sandbox and the
busy jobs: quiet ones ("needs an update"), a task due tomorrow morning, a Photo & Video Agent shoot with
its brief and shot list, a Recurring Tasks agent task ("Weekly on Mondays"), a task imported from the old
portal with its old notes and a texted reply filed for Jordan, an amount in a task's words (hidden without
the prices switch), tasks without a project and finished ones; on a task page the DEMO button also offers
"Someone else adds an update", "Someone else finishes a task" and "The office gives you a new task" (live
updates, the finished-elsewhere notice). The map's tiles are drawn in the page (nothing goes to
OpenStreetMap). For the timesheets the demo has eleven made-up employees (five linked to
those accounts; Riley Lead's crew of five; one who has left), four weeks of hours with overtime, a
Saturday, leave days, a day split across two jobs and one imported row whose job matched no project,
and last week's sign-offs (one gone stale because an hour changed after it). On a timesheet page the
DEMO button also offers "Someone else changes an hour this week" (live updates, stale sign-offs). The same button turns the connection off, shows two colleagues online,
lets "someone else" edit the open project, and resets the demo data. Two tabs signed in without
"keep me signed in" are two people over the same demo data (they see each other's changes and
presence). The published site has no switch for any of this: the imitation exists only in pages
served by `tools/devserve.mjs`, which binds to 127.0.0.1.

For phase 6 the demo has a made-up DCR server computer running DCR Agents 2 (`tools/fake/pc-demo.js`): it takes
each console request a moment after it is made and answers it with made-up agents, timesheets, tasks, photo
plans, assistants, training, activity, replies, people and settings (the real computer's allowlist of 122
methods; a change it asks about first, it asks about first), and it answers each chat message a few seconds
later (a reminder card for "remind me at 3 pm to ...", an e-mail draft card, never an amount). Jordan Field,
Riley Lead and Avery Admin have assistants (the office reads Jordan's and Avery's chats, not Riley's); the
managers have none ("ask the office"). On the console and assistant pages the DEMO button also offers "The DCR
server is off" (requests and chats wait), "The office writes to you in the assistant chat" and "Admins' assistants
read the company's records": with it on, Avery's questions about late bills, hours, every job, an update on a task, a
note to keep in mind or an email are answered from the made-up records, a look-up at a time.

The Files tab's OneDrive part (Part 4) is served switched on in the demo (`js/repo/onedrive.js` `LIVE` is off in the
published file until its go-live): a made-up OneDrive per project (`tools/fake/p7-onedrive.js`) with Floor Plans, Photos,
Documents and the old portal's copy, names about prices or money (hidden without prices) and plan files (`.takeoff` /
`.pdfnotes`: shown to everyone, any name - the owner's D3 of 2026-12-19, broad since 2026-12-20 - but a PDF's markup
file, "<pdf name>.PDFNotes", only to whoever sees its PDF: rule M of 2026-12-20), a program (never opened), 40 photos on the sandbox (the list's "Show more"); `lead@` and `manager2@` have "Can upload to OneDrive" (an admin
always); A805 has no folder yet (Make the folder), A804 only a folder of another name (never a second one), and the test
project A000T2 has the admin's OneDrive self-test. `node tools/devserve.mjs --onedrive-off` serves the module as published.

In Claude Code the same server is the `portal2-demo` entry of `.claude/launch.json`.

## Tests

```
node --test                                        # pure modules, the demo engine, the site guard
node tools/check-pages.mjs --out <folder>          # headless Chrome/Edge: sign-in rules, service worker, queue
node tools/e2e-demo.mjs --out <folder>             # every P1 flow as every role + screenshots (final_*.png),
                                                   # then the P2 walk (--p2 checks | shots | none)
                                                   # and the P3 walk (--p3 checks | shots | none)
node tools/e2e-p2.mjs --out <folder>               # the P2 walk alone + screenshots (p2_*.png; --shots none)
node tools/e2e-p3.mjs --out <folder>               # the P3 walk alone + screenshots (p3_*.png; --shots none)
node tools/e2e-p6.mjs --out <folder>               # the P6 walk alone + screenshots (p6_*.png; --shots none)
node tools/e2e-aa.mjs --out <folder>               # an admin's company answers + screenshots (aa_*.png; --shots none)
node tools/e2e-p5a-pm.mjs --out <folder>           # the Progress Chart walk alone + screenshots (pm_*.png; --shots none)
node tools/e2e-p5a-est.mjs --out <folder>          # the estimates walk alone + screenshots (est_*.png; --shots none)
node tools/e2e-p7-est.mjs --out <folder>           # the estimate editor walk + screenshots (est7_*.png; --shots none)
node tools/e2e-p5b-books.mjs --out <folder>       # the books walk alone + screenshots (books_*.png; --shots none)
node tools/e2e-p5b-ledger.mjs --out <folder>      # the ledger walk alone + screenshots (ledger_*.png; --shots none)
node tools/e2e-p5c-sales.mjs --out <folder>       # the sales walk alone + screenshots (sales_*.png; --shots none)
node tools/e2e-p7-onedrive.mjs --out <folder>     # the Files tab's OneDrive part + screenshots (od_*.png; --shots none)
node tools/e2e-p7-plans.mjs --out <folder>        # the plan buttons and the Floor Plans card (plans_*.png; --shots none)
PGLITE_DIR=<folder> node tools/schema-check.mjs    # Portal 2's queries against Desktop 2's migrations
PGLITE_DIR=<folder> node tools/pglite-serve.mjs    # the site over PGlite with the real migrations (127.0.0.1:8793)
PGLITE_DIR=<folder> node tools/e2e-p5b-pglite.mjs --out <folder>   # the P5b pages on it + screenshots (p5b_final_*.png)
PGLITE_DIR=<folder> node tools/e2e-p5c-pglite.mjs --out <folder>   # the P5c pages on it + screenshots (p5c_final_*.png)
node tools/e2e-p10-photo.mjs --out <folder>       # the shoot schedule walk + audits (shoots_*.png; --shots some|none)
DCR_DESKTOP2_DIR=<folder> PGLITE_DIR=<folder> node tools/e2e-p10-photo-pglite.mjs --out <folder>   # on PGlite (pglite_*.png)
node tools/photo-words.mjs [--check]                # the photo files' words from tests/vectors/photo_files_cases.json
node tools/e2e-p10-photo-files.mjs --out <folder>  # the photo files walk + audits (files_*.png; --shots some|none)
DCR_DESKTOP2_DIR=<folder> PGLITE_DIR=<folder> node tools/e2e-p10-photo-files-pglite.mjs --out <folder>   # real migration + real gdrive
node tools/e2e-pp1.mjs --out <folder>              # the project page's shell (pp1_*.png; --only tabs,side,activity,tasks,head,links,back,line,auth)
node tools/publish-check.mjs [--squash] [--base origin/main] [<branch>]   # what a push to main publishes (exit 1: found)
DCR_DESKTOP2_DIR=<folder> PGLITE_DIR=<folder> node tools/ready.mjs        # all of it on an LF copy of the commit (--list: what)
node tools/publish.mjs [<commit>]                  # may this commit go live? (--push: on the owner's yes only)
```

- `tools/check-pages.mjs` and `tools/e2e-demo.mjs` start the demo server on a free port and run a
  local Chrome or Edge headless with a throw-away profile. They collect every security-policy
  violation and console error on every page. They never talk to Supabase.
- `tools/e2e-demo.mjs` signs in as admin, manager, manager with prices, accountant, lead, field and
  viewer and checks what each may see and change, a Board drag (status + one log line), Overview
  autosave and "changed by someone else", Log and Journal entries, a journal photo with its caption,
  Site Photos with a GPS fix (nearest project, the pin, three photos at once, offline then online),
  Search, Log History, the journal report, the offline overlay, the install prompt and presence.
  It saves light and dark screenshots at 390 px and desktop width.
- `tools/e2e-p2.mjs` signs in as admin, manager, accountant, lead, field and viewer and checks the home
  cards and the top bar, every P2 page each may open (and the refusal of the others), a day and a
  vacation day from the phone (?date=, the schedule over the normal hours), Batch Entry for three of a
  crew, Team Sheets (the stale signature, a re-confirm, a change arriving while the confirm dialog is
  open -> 409 and nothing confirmed, live updates, Add / edit / delete, the CSV with its formula guard,
  read only for the accountant), the Time Card, Employees & crews (a new employee, a crew), Settings'
  employee section and the PDF (downloaded, `%PDF-`); and what the P2 review found: a change whose live
  event never arrived -> 409 (then, after the on-focus refresh, the signature carries what the screen
  shows), someone who has left (a printable Time Card, correctable entries; a link naming nobody in
  scope never shows one's own card), a lead without a crew (no Batch Entry), the desk Time Sheet's card
  buttons at tablet widths, the top bar on one row at 1366 / 1280 / 1100 / 900 px. It needs jsDelivr for
  jsPDF; nothing goes to Supabase. Screenshots: `p2_<page>_<role>_<light|dark>_<desktop|phone>.png`.
- `tools/e2e-p3.mjs` signs in as admin, manager, accountant, lead, field and viewer and checks the home
  cards (My Tasks with the badge the summary gives, Tasks on Map) and the top bar, My Tasks (the lists each
  role has; read only for a viewer; on a phone a task is the whole screen), the map (Leaflet, the pins,
  the person picker, a pin's sheet, New task here only for those who may create) and the project's Tasks
  tab; then, as field on the phone, the reminder link to a shoot (brief, shot list ticked on the phone), a
  quick phrase sent (via portal, the client key), no signal (the words and the key stay; the resend adds
  ONE note), Mark complete with a closing note, a task finished elsewhere while open (the words typed
  shown back), a note refused on a task finished with no live event ("already complete", the words shown
  back), a task handed away, a new task arriving live; as lead the crew's list, a new task for Jordan (one
  outbox row, the Access wording, the link, drained by the push function) and the project tab's tick,
  untick and a note; as manager the map's filters, New task here and a pin moved by hand (manual); Q3 in
  the pages (the project's Tasks tab shows a field person and a viewer only theirs and the ones they made);
  an amount in a task masked for a field person; the reminder link through the sign-in (signed out ->
  `index.html?next=` -> the task); Settings → Phone reminders on an Android phone (on, the test notice,
  the home switch, a lead's new task drained to the phone, off) and an iPhone in Safari ("Add to Home
  Screen first"). It needs jsDelivr for Leaflet; nothing goes to Supabase or OpenStreetMap. Screenshots:
  `p3_<page>_<role>_<light|dark>_<desktop|phone>.png`.
- `tools/schema-check.mjs` loads every migration of DCR Desktop 2 (`DCR_DESKTOP2_DIR`, default
  `../DCR Desktop 2`) into PGlite (`PGLITE_DIR`: a folder whose `node_modules` has
  `@electric-sql/pglite`) and runs Portal 2's own `sb.js`, `repo/*.js`, upload queue and `live.js`
  over `tools/pglite-rest.mjs`, as made-up people of every role (and the agents account, an
  inactive one, a temporary password). Every table, column, embed, RPC parameter name, trigger and
  policy is the database's own; the expected rows and refusals are asserted per role. With M3 it also
  checks the task pieces: who reads which task through REST (Q3), the lists and the summary, Q8's
  creation rules and the guards, the outbox notice, add_task_note (one note per key, "already complete"),
  complete_task (one transaction, PT409), the "no longer yours" tombstone, the live channels, the agents
  account, and that `map/tasks.js clockOf` answers DCR Desktop 2's shared clock cases
  (`tools/pglite_check/task_clock_cases.json`) exactly as `app.task_clock` does. Signed out (anon) every P3
  table answers nothing and every P3 RPC is refused; no answer a lead gets carries a priced task column.
  **Phone reminders end to end**: `push2.js` on a stand-in browser (real P-256 subscription keys) calls DCR
  Desktop 2's own push function (`supabase/functions/push/handler.ts` and `sql.ts`, its SQL run as the
  service role with no JWT, as `index.ts` does) over the same database, with a stand-in push service that
  decrypts what it receives and verifies the VAPID token (a key pair made in memory for the run): every
  role keeps its own subscription row and nobody, an admin included, reads or removes another's; the key
  for every active account, 403 for an inactive one, 401 signed out, 503 without keys; `send` only for an
  admin or the agents account; the test notice reaches the caller's own devices only; a lead's new task
  reaches the field person's phone as "New task" with `my-tasks.html?task=<id>`, once, and a dead device
  (410) is pruned; a shared phone moves to the person who turns reminders on there; five devices at most.
  With M4 (`20261023000100_agents_core`, DCR Agents 2's database surface) it also checks DCR Agents 2's line
  on an admin's home page: `repo/agents.js serverStatus()` (rpc `agents_server_status`, an admin's only:
  every other role, the agents account itself and anon get 42501) and `map/agents.js serverLine()` —
  "DCR Agents 2 PC - not seen yet" before any heartbeat, "last seen just now" after the agents account's
  `agents_heartbeat`, amber once it goes quiet — and that the agents account still reads no table.

- `tools/e2e-p6.mjs` signs in as admin, manager, accountant, lead, field and viewer and checks the home cards (My
  Assistant with the badge the database's counts give; DCR Agents 2 with the server's dot and Assistants for an
  admin only), the console (an admin's status bar and eleven tabs; "Only an Admin can manage DCR Agents 2." for
  anybody else, with nothing asked), My Assistant (on, or "ask the office") and Assistants (refused for anybody
  but an admin); then, as admin, every console tab drawn from the made-up DCR server through the relay (all the
  admin's own requests, answered, woken by Realtime) and Pause everything / Resume asked first; as field on the
  phone, the six panels, a question answered live with a reminder card, no signal (the words and their client id
  kept, the resend ONE message), the office's item only ticked, a to-do added / ticked / deleted, the briefing
  time and Spanish, a note kept, a note from the office arriving live ("1 new") and read; as admin on Assistants,
  a private chat ("does not read"), the office reads turned on, the office's to-do reaching the field person's
  open page live, the manager's assistant turned on while their page is open. Screenshots:
  `p6_<page>_<role>_<light|dark>_<desktop|phone>.png`.
- `tests/console/*.test.mjs` are the old portal's page tests of the console (the shell and every tab, with an
  `<img onerror>` in every string the server sends), pointed at the ported files; the shell's stand-in browser
  gives it a bridge over the old relay fake, so the request mechanics are tested unchanged.
- With M6 (`20261024000100_agents_phase6`), `tools/schema-check.mjs` runs `repo/console.js` and
  `repo/assistant.js` against the real migration: every name and parameter; an admin's request read back with
  console_get, another admin's id the same 404 as an unknown one, every other role refused; the lease holder
  takes and answers it; expired and lost worked out on read and stored by the purge; 20 open, 60 a minute (the
  wait), 20,000 characters; the agents account joins only `agents2-console` and `agents2-assistant`; My
  Assistant off until the office turns it on, the old GET (the agenda without amounts, unchanged at the same
  revision, the badge's counts) and every POST op as the page sends it; the office's list, the chat only while
  office reads is on and only from when it went on (the note that tells the person first), the office's items
  read-only for the person, every other role refused; the agents account reads no row of the chat (a question
  waiting is an id in `assistant_waiting`).
- An admin's company answers: `node tools/e2e-aa.mjs [--out <dir>] [--shots all|none]` walks the switch and the log on
  Assistants, and My Assistant on the phone and on the PC (what is being looked up, tables, the cards tapped, a
  hostile answer that stays text, a question opened twice, the switch turned off, a field person's page unchanged).
  `tests/p6-assistant.test.mjs` has the rules, `tests/p6-assistant-company.test.mjs` drives the two pages in node;
  `tools/schema-check-aa.mjs` (run by schema-check) holds both pages' modules to the real migration
  (`20261227000200_admin_assistant`), with a company answer written as the office PC writes it. The whole way of a
  question - these two pages, that database, DCR Agents 2 and a scripted Claude - is DCR Agents 2's
  `tools/e2e_admin_assistant.py`.

**P4 (DCR Agents 2 core).** Portal 2's only change is that admin line on the home page (`hmAgents`, drawn
by `shell/dashboard.js`; the demo database answers it from a made-up PC). Before M4 is pushed the RPC is
missing and the line simply stays hidden; nothing else on the page depends on it.

The money mask, the file-name rules and the project-location rules are checked against vectors
taken from DCR Desktop 2 (`tests/vectors/`). `tests/core-site-guard.test.mjs` checks every page for
the security policy meta tag, no inline script or handler, pinned library versions, no regular
expression look-behind (older iPhones), Portal 2's own browser names and no trace of the demo mode.

## Timesheets (P2) in short

- The pages read and write `timesheets` under the crew scope of migration M2 (`20261021000100_people_timesheets`):
  admin and manager everyone; the accountant reads everyone and writes only their own (Q7); a lead self
  and crew; field self; a view-only account reads its own and writes nothing. The pages only hide what
  the database would refuse (`pages/ts-shared.js context()`).
- People are `employees` rows (`rpc my_roster()` for the pickers: names, numbers and normal hours, never
  phone or address); a leave day is a `kind`, never a project; dates are calendar days and clock times
  plain times; weeks run Saturday to Friday in company time. Someone who has left (`active` off) is
  never offered for new hours, but stays on the Time Card ("(left)") and in the form of their own
  entries, for whoever has them in scope. One's own row is read with named columns (Settings): the
  employee notes are readable by the person and their lead in the database (M2), so the editor says so
  and Portal 2 never carries them to the crew's phones.
- Sign-off goes only through `timesheet_weeks`, `confirm_timesheet_week` and `unconfirm_timesheet_week`:
  a confirmation sends the fingerprint of the rows the screen shows (`map/timesheets.js
  weekFingerprint()`, the same formula as `app.timesheet_week_state`, checked by schema-check) — never
  the value `timesheet_weeks` handed back — so the database answers 409 whenever the screen is behind:
  a change while the dialog was open, or one whose live event never arrived. Rows and sign-offs are
  always read together (also the 90-second and on-focus refreshes).
- Batch Entry is for admin, manager and leads with a crew; a lead without a crew is pointed to the
  Time Sheet.
- Until the timesheet Saturday after DCR Agents 2 is live (BLUEPRINT 4.4) the pages are tried by the
  office and one lead on the live test project A000T2 (A267 is the demo's sandbox only); the history
  import waits for that evening.

## Tasks (P3) in short

- The pages read and write tasks under migration M3 (`20261022000100_tasks_push`) and the read rule of M1
  (Q3): the office and leads read every task; field and view-only people the ones given to them or made
  by them. A task is given to anyone by admin, manager and lead, by field and the accountant only to
  themselves or nobody (Q8); a view-only account creates and updates nothing. The pages only hide what the
  database would refuse (`map/tasks.js canCreate / canAssignAnyone / canWork`).
- **My Tasks** (`my-tasks.html`, the old page and its habits) reads `rpc my_tasks`: 'mine' for everyone,
  a lead's 'crew' (their crew's accounts through `crew_members` / `employees.profile_id`) and the
  office's 'everyone'; needs-an-update first, with the database's clock (`app.task_clock`: more than five
  Pacific days without a note; a shoot is never stale through its day). `?task=<id>` (the reminders' and
  the new-task notice's link) opens the task: a task finished since says so, one that is not the
  person's says "not on your list" (the same answer as one that does not exist).
- An update is `rpc add_task_note`: one line, at most 2,000 characters, written as a `task_notes` row
  (via `portal`). What is typed is a draft on this phone (`dcr2:taskDraft:<profile>:<task>`) until the
  database has it; each send carries a key kept with the draft, so the resend after a lost answer adds
  nothing twice. A note on a task finished meanwhile is refused ("already complete") and the words are
  shown back. Mark complete is `rpc complete_task`: the status and the closing note in one step.
- Live: tasks, notes and the "no longer yours" tombstone (`deletions.for_user`, M1) arrive through
  Realtime; a task finished or given away while open closes with a notice that shows what was typed.
- **Tasks on Map** (`tasks-map.html`): the old map's script moved into `js/pages/tasks-map.js`, its 36
  inline handlers (also the ones inside the popup HTML) are listeners, every word is escaped. Leaflet
  1.9.4 comes from jsDelivr with its integrity hashes (named in this page's `script-src` only); the pins
  are CSS (no picture from the CDN). One pin per project (`projects.lat` / `lng`); a project without a
  point is placed from its address (OpenStreetMap's search, one a second) and offered to
  `set_project_location` (geocode: it only fills an empty point). Moving a pin by hand is for managers
  and admins (`manual`).
- **The project's Tasks tab**: Pending / Completed / All, the tick (`complete_task`) and untick (a
  versioned PATCH), a row opens its updates and a box for one. The old tab's priced columns do not exist
  in this database.
- **The home page's badge**: `rpc my_tasks_summary` — one's own tasks needing an update in red, else
  one's own open tasks, else a lead's crew's (the office's everyone's) needing an update, dimmed.
- A new task given to someone else writes its notice into `notifications_outbox` (the tasks trigger, the
  Access wording, the `my-tasks.html?task=<id>` link); the page then asks the `push` function to send the
  waiting notices (`{op: 'drain'}`, fire-and-forget). The e-mail is DCR Agents 2's (P4), off until the
  owner turns `task_email_enabled` on.

## The DCR Agents 2 console and the assistants (P6) in short

- **The console** (`agents-console.html`, admins) is the old portal's web console: its shell and its eight tab
  modules (Dashboard, Agents, Timesheets and Tasks, Photo & Video, Assistants, Training, Activity / Replies /
  People, Settings) are the old files; the tab modules unchanged, the shell changed only at its four network
  points, which `js/console/bridge.js` answers from migration M6 in the old shapes: the status bar from rpc
  `agents_server_status` (ready, consoleOn), a request `console_request` -> `{id, at}`, reading it
  `console_get` (the old answer; expired and lost worked out by the database), cancelling `console_cancel`. The
  page listens on Realtime to the admin's own rows of `agents_console` (RLS lets nobody else's through), so an
  answer is read the moment it lands; the old poll stays as the fallback (every 5 s while the channel is joined,
  else 1 s then 2 s). Everything the DCR server does is checked again on the server computer; the database
  re-reads the admin role on every request and allows 20 open, 60 a minute and 900 an hour. The page never opens
  inside another site's frame.
- **My Assistant** (`my-assistant.html`, everyone; a phone page) is the old page: M6 answers `rpc my_assistant`
  as the old GET (the state, the agenda: one's own hours, open tasks and shoots, hours filed and the jobs' last
  log lines, scrubbed of amounts and clients' words by the database), `assistant_say` and `assistant_op` as the
  old POST. A message is kept on the phone with its client id until the database has it (the same id is
  accepted once: a lost answer never makes a second message); five may wait. The answers come from DCR Agents 2
  on the DCR server and arrive over Realtime on one's own rows (a channel that drops puts the page back on its
  5-second read at once). Items the office added are only ticked done.
  On a weak signal it says so after 2.5 seconds, as the project page does (`pages/patience.js`); a change that got no
  answer is looked for before a word is said about it, in the form the database keeps the words in (`map/assistant.js`
  keptSame), and what was typed for it stays in its box until it is saved; the box rests meanwhile. A question without an
  answer keeps its client id until it stands in the chat: the box is then emptied, and the same words are a new question.
  A question typed and not sent and the language are kept per profile (`dcr2:myAssistant.*`); the question goes at every end
  of the sign-in, and signing out asks first (`js/kept.js`).
- **Assistants** (`assistant-admin.html`, admins) turns a person's assistant on or off and the office's reading
  of their chat and notes (`assistant_set`; from when it is turned on - what was written before stays private, and
  the person gets a note each time it changes), shows one person (`assistant_office_view`: the chat and the notes
  only while the office may read them, since then) and keeps the office's own reminders, to-dos and events for them
  (`assistant_office_item`). It works while the DCR server is off.
- **An admin's assistant and the company's records** (DCR Desktop 2 `docs/ADMIN-ASSISTANT.md`). While the switch
  "Admins' assistants may read the company's records" is on (Assistants; `settings.assistant_company_reads`, off at
  first: turn it on after DCR Agents 2.5.0 is installed; a versioned update, asked about first), an admin's assistant
  answers from the company's records, amounts included; it only reads. `my_assistant` then tells an admin's page
  `company {on}`, `looking {n, why}` (what is being looked up: asked every 5 seconds while a question waits) and
  `openedTwice` (questions the PC opened with a second key), in its "unchanged" answer too; an answer carries
  `company: true`. Such an answer may hold up to two tables (`map/assistant.js tableCard`: 6 columns, 60 rows, "60 of
  143 shown, total of all 143"; the rows without a figure are named beside the total; no total when the list was cut; a
  long table scrolls inside itself, its headings, its total and its first column in sight) and cards to tap: a task
  update, with the task's job (`repo/tasks.js addNote`, its client key `aa:<message>:<place>`: two taps, or two devices,
  write one), and a note to keep (`memory.add`; the database marks one whose words are the records', the lists say so,
  and it goes with the person's right). A question typed and not sent leaves this device at every end of the sign-in
  (`js/kept.js`, "close"). Everything is text; a table's row links to `project.html`, `bill.html` or `my-tasks.html` by an
  id of digits and nothing else. When the switch or the person's right goes, every such answer leaves the page the
  next time it asks, and an open dialog with a reminder's words closes (`common2.js closeDialogs`): it asks when it is
  looked at again, and every minute while an admin has it open (a turned-off account hears nothing over Realtime). An
  e-mail draft goes into the mail app's link whole or not at all (`map/assistant.js mailDraft`): a longer one keeps the
  address and the subject there, and the card says to copy it (everybody's drafts, not an admin's alone). Otherwise
  everybody else's page is unchanged. Under the switch,
  Assistants shows the look-ups (`assistant_look_log`): who, when, how many, which lists, what was opened twice, who
  turned the switch; the reasons and the queries only of one's own questions or of a chat the office may read. On a
  database without the switch none of it shows.
- The home page: My Assistant for everyone, with the old badge (answers not read, else what is due today:
  `my_assistant` with `p_summary`); DCR Agents 2 (with the server's dot) and Assistants for admins.
- Guided Assist is not built (Q21: dropped). The service worker keeps My Assistant ahead on phones, not the
  admins' pages.

## The web estimate editor (owner 2026-10-24: Q12 reversed) in short

- **Who.** An Estimator: an admin, or a manager with the Estimator switch (`profiles.can_estimate`, migration
  `20261028000100_estimator` in DCR Desktop 2; set by an admin). The Estimate tab reads the switch fresh
  (`repo/estimates.js estimateAccess`) and only then fetches the editor; everyone else keeps the view-and-print tab
  ("view only"). A database without the migration (no column, no `estimate_edit_read`) keeps the tab read only, so the
  site may go out before or after it. Takeoffs stay view and print.
- **What.** ＋ Estimate / ＋ Change order (a plain insert: the database numbers it); ＋ New group (owner 2026-10-27: a
  name only - an empty group, a name in the estimate's group order with no item, "Empty" on its card; its items come
  with its ＋ Item); a tap opens a sheet - the estimate (name, description, the terms with prices, status, archive,
  duplicate with prices, delete), a group (rename, Up / Down, a new item in it, Delete while it is empty) or an item
  (name - a text area, one line or several -, type with Labor / Material / Sub-contractor boxes, a switch that clears
  what the type hides after asking, assigned, notes and the live total with prices; Up / Down, Move to group, Move to
  estimate, Delete). The group code is neither shown nor set (owner 2026-10-27; the column stays, and an item added
  to a group takes the code its items carry). Empty groups need `estimate_edit_read` from migration
  `20261029000100_estimate_links_groups` (before it a web Group ▲/▼ would write the order without them). Rolling
  that migration back (DCR Desktop 2 `tools/rollback/20261029000100_estimate_links_groups_down.sql`) means
  republishing Portal 2 at `449fa72` the same day: this site's ＋ New group writes an empty group into the group order,
  and the `estimate_edit_read` the rollback puts back never sends it (the web would say "added" and show nothing).
  Every write carries the versions it was shown (`save_estimate_item`: the row and its price
  row in one transaction); someone else's save first: the same changes again when they touched other fields, else the
  conflict panel (Keep theirs / Use mine). A full-screen sheet on a phone, Save always in view, 44 px controls.
  Closing a sheet with changes asks "Save changes?" (owner 2026-10-27, as DCR Desktop 2): Save - the sheet closes once
  the save went through -, Don't save, Cancel.
- **Without prices** (a quantities-only Estimator): the database sends no amount, note or term at all
  (`estimate_edit_read`), the words amount-free; a word that quotes an amount is shown that way, read only, never
  sent; no price box, no Approved, no Duplicate; an approved estimate's status, archive, items, type and quantities are
  kept; a group whose name or code quotes an amount is not renamed, moved into, reordered or deleted. Each of these is the
  database's rule too (the approval gate, the approved lock, the words guard), so nothing typed elsewhere gets round it.
- **Demo:** `estimator@demo.test` (Robin Estimator, a manager with the switch and no prices) and `manager2@demo.test`
  (Quinn, an Estimator with prices); `manager@` stays a manager without the switch (read only).

## Sales estimates (P5c) in short

- **Who (Q10, owner 2026-10-21).** The "Sales estimates" switch (`profiles.can_sales_estimates`, migration M5c
  `20261027000100_office_lists`): an admin always has it; an admin gives it to anyone in DCR Desktop 2 (Users). With it a
  person READS the sales tables and the sales-media bucket; WRITING them is `app.can_edit('sales')` — an admin, or a manager
  with the switch — so anyone else with it opens everything read only. The pages read the switch on their own
  (`repo/sales.js salesAccess`); the home page's Sales Estimates card (Sales & Marketing) appears once it says so.
- **Money (2.1, Q10).** A comp's final price and cost per SF are `sales_reference_prices`; an estimate's benchmark, range,
  the estimator's rates and the priced output are `sales_estimate_prices`; both need the prices switch as well. Without it
  they never reach the browser (the embeds come back null), the columns and the money steps are not shown, and a save from
  such a person never sends them, so it never touches what a priced estimator worked out. The price rows are made by the
  database with every comp and estimate and written with a versioned PATCH (409 on a stale one). Words a person typed that
  quote an amount (notes, transcripts) are masked for anyone without prices and are then read only (a masked copy is never
  saved over the words).
- **Pictures, drawings, voice notes.** Everything is in the private bucket `sales-media`
  (`estimates|references|materials/<…>/<uuid>/<name>`, opened with signed URLs). A CME drawing is saved under the gallery
  entry's `cme` key, its PNG at `estimates/<EST-ref>/cme/cme-<drawing id>.png` — the one name the bucket lets a sales editor
  replace in place (one drawing, one file); a person can never write a new `cad` value (the old sketch tool's drawings are
  only kept, and opened in the old portal). The pictures' "URL" intake is gone (the security policy shows no other site's
  picture); an old link is kept as a link.
- **Not built here (Q20, updated by the owner 2026-10-24):** the plans library, takeoff-web and the `.takeoff` files stay
  in the Plans Archive; floor-plan PDFs go into the project's OneDrive Floor Plans folder from the Files tab (Part 4).
  Since 2026-10-26 Search, the project page and the home page link into takeoff-web ("The plan buttons" below).

## Part 3 (owner 2026-10-24): switches, New Project, the project picture, expenses, Takeoffs link

- **Switches (migration `20261028000100_estimator`, DCR Desktop 2).** `profiles.can_estimate` — the Estimator switch:
  `app.can_edit('estimates')` is an admin, or a manager with it (managers only; an admin always has it) — and
  `profiles.can_upload_onedrive` — adds files to the project's OneDrive folder through the web broker (every role but
  view-only; an admin always). Both are off by default for everyone but an admin. An admin sets them, with Sees
  prices, on admin.html → **Access** (`rpc admin_set_profile`; ticking Estimator ticks prices too — untick prices
  for a quantities-only estimator); financials, approving payments and Sales estimates stay in DCR Desktop 2 →
  Users. DCR Desktop 2 itself is not gated by the OneDrive switch (each PC writes through its own OneDrive sync).
  The sign-in reads the two columns when the database has them and asks again without them before that
  migration, so the site may go out first; `shell.js can()` uses them as button hints only.
- **New Project** (the Board's "＋ New Project", `board.html?new=1`, and "New project…" in a project page's "⋯"):
  one dialog (`js/pages/new-project.js`): name, address, city, state, ZIP, the client, start date, how it starts,
  scope and the labor rate's zone (a zone alone needs no prices switch; a custom rate does). One attempt: Create
  waits for its answer, a lost answer says the project may exist and sends nothing more; closing the dialog
  mid-create still says the number with its link. Then the project's OneDrive folder (`js/repo/onedrive.js`, the
  Edge Function `onedrive`, op `ensure_folder`) and the project's page. The folder step is off until `LIVE` in
  `js/repo/onedrive.js` is set to `true`, in the same release as the Files tab's OneDrive part: before that no
  OneDrive call is made and nothing is said (a browser cannot tell a function that is not deployed from being
  offline). Once on, a folder not made is said with its reason, and that DCR Desktop 2 (the project's Files tab)
  makes it. A lead converted to a project gets the folder step too.
- **The project picture** (admin, manager): 📷 on the project header (camera or library), made in the browser at
  most 800 px and drawn again (no EXIF / GPS; JPEG, PNG only for transparency; never SVG; over 60 megapixels or
  40 MB refused before decoding), straight to Storage `p/{project}/thumbnail/{uuid}/thumbnail.jpg`, its `files`
  row, then the project's pointer (versioned). ✕ takes it off.
- **Expenses** (money editors: an admin, or a manager or accountant with financials): "＋ Add expense", ✎ on a row
  and ＋📎 for another receipt, with DCR Desktop 2's cost form rules (`js/map/cost-form.js`); receipts go through
  the upload queue to `f/{project}/receipts/…` with the cost's id. No delete: correct a cost, or add a negative
  credit. The dialog's code is fetched only when used (never on a crew phone, not in the offline list).
- **Takeoffs:** "📐 Plans Archive (takeoff-web) ↗" opens takeoff-web at the project's number (Q20 as updated:
  the floor plans are in the project's OneDrive Floor Plans folder, the `.takeoff` files in the Plans Archive).
- **Elsewhere:** the OneDrive Files tab (list, open, upload) is Part 4 below; the web estimate editor has its own
  section ("The web estimate editor").

## The Files tab's OneDrive part (Part 4) in short

- **What (owner 2026-10-24, D9 / D10; Q5 and the plans part of Q20 reversed).** The project's Files tab shows the
  project's folder in the owner's OneDrive (`/Projects/<folder_name>/`: Floor Plans, Photos, Documents, "Old portal
  documents" read only, and their folders - the folder DCR Desktop 2 and the office PCs have). Every active person
  browses it and opens its files, on a phone too, without a Microsoft account; a person with **Can upload to OneDrive**
  (`profiles.can_upload_onedrive`: an admin always; ticked per person for managers, accountants, leads and field) adds
  files to **Documents** or **Floor Plans** (or the folder of them open now) - the picker, or dropped on the box.
  Photos and voice notes keep the capture bar (cloud, kept on the device until sent); `.takeoff` files stay in the Plans
  Archive and takeoff-web. Below it, "Stored in DCR" lists the cloud rows as before.
- **How.** Through ONE Edge Function, DCR Desktop 2's `onedrive` (the "broker"; its `docs/ONEDRIVE.md` is the
  Microsoft setup and §15 the contract), which holds the only Microsoft secret, acts with the person's own sign-in
  (never a service key) and asks the database who may do what (`onedrive_context`, `record_onedrive_file`, migration
  `20261028000200_onedrive`). `js/repo/onedrive.js` is the only code that calls it (pages never call a function). An
  upload's bytes go **straight from the browser to Microsoft's upload URL** in chunks (multiples of 320 KiB, at most
  191 of them, `Content-Range`, **no Authorization header**); the URL lives in the page's memory only (never the upload
  queue, never stored, never logged); a lost connection resumes where Microsoft got to; a session that is gone starts
  over only after the broker says the file is not there already (a lost last answer never makes a second copy). The
  broker then records the file's row (storage local, source portal2: DCR Desktop 2 lists it as a file a PC copied there).
  A download is a link made per click and opened at once (a file download: the page stays).
- **Never shown, never sent.** For people without prices the broker leaves out names about estimates, change orders,
  quotes, proposals, bids, contracts or money, and names that quote an amount (every name with a money stem also
  without financials, one about prices too: "Subcontractor Invoices"; a word counts right after a number too:
  "A753Estimate.pdf") - at every depth, as if missing; the page checks the same rules (`js/map/onedrive.js`) before
  anything is sent and masks amounts on screen anyway. **Plan files are the one exception (the owner's D3 of
  2026-12-19):** a `.takeoff` or `.pdfnotes` file is shown and uploaded by everyone who sees or uploads files, under
  its name as typed (`isPlanFile`, `fileNameHidden`) - a money stem in its own name too ("Invoice 4.takeoff": the
  broad reading, the owner's answer of 2026-12-20); its folders keep every rule. **But a PDF's markup file follows its
  PDF (rule M, the owner's answer of 2026-12-20: "Markup follows its PDF"):** the old portal saves a PDF's markups
  beside it as "<pdf name>.PDFNotes" ("Invoice 4.pdf.PDFNotes"; " <n>" before ".PDFNotes" when renamed aside, " (<n>)" when DCR Desktop 2 copies it
  beside itself, " - Copy" from Windows Explorer) - such a
  file (`pdfOfMarkup`) is hidden, refused and its name masked as its PDF's would be, so whoever cannot see
  "Invoice 4.pdf" cannot see its markup either; every other plan file ("Invoice 4.takeoff", "Invoice 4.pdfnotes") keeps
  any name. The shared cases are DCR Desktop 2's `tools/pglite_check/pdf_markup_cases.json`
  (`tests/vectors/pdf-markup-cases.json`, a byte copy). Uploads take PDFs,
  pictures, videos, Office files without macros, text and CAD files and the plan files (`acceptFor()`: the same list
  for everyone); never a lock or system file; never into Documents/Items; never a name or folder hidden from the person
  uploading it. A 503 busy's `Retry-After` is read (the broker exposes it). Programs
  and shortcuts are listed but never opened. A file the database will not list (a priced name a price person uploads)
  stays in OneDrive and the page says so.
- **The security policy.** `project.html` alone adds `https://netorgft10120038-my.sharepoint.com` (the OneDrive host,
  `ONEDRIVE_HOST`) to `connect-src`; downloads are navigations. No tenant, app or drive id and no secret is anywhere in
  this repository (`tests/core-site-guard.test.mjs` checks site, tools and tests).
- **Live since 2026-10-25** (`LIVE = true` in `js/repo/onedrive.js`, after the probe's 9 PASS - the top level shows the
  app nothing but Projects - and the self-test's 8 PASS on A000T2). Before that, as shipped first:
- **Off until its go-live.** `LIVE` in `js/repo/onedrive.js` is `false`: the published site makes no OneDrive call and
  the Files tab is as before - except for an **admin on the test project A000T2**, who sees the OneDrive part and the
  **OneDrive self-test** (eight steps, PASS / FAIL with the broker's code: status and the narrow grant, the folder, an
  upload in two chunks straight to OneDrive, recorded, recorded again (`already`), the same name renamed, listed and
  opened with a ranged GET, a program refused). Every other OneDrive call of the site (the New Project dialog's folder
  step too) waits for the same switch.
  The self-test's two files are deleted by the owner afterwards (OneDrive and DCR Desktop 2): the portal never deletes.
- **Tests.** `tests/p7-onedrive-*.test.mjs` (the rules with the shared stem vectors, the client's bodies and error
  mapping, the uploader over a made-up upload session, the demo's broker as every role, the self-test end to end, the
  page sources); `tools/schema-check-p7-onedrive.mjs` (inside `schema-check`) runs the same modules through DCR Desktop
  2's own `handler.ts` on the real migrations; `tools/e2e-p7-onedrive.mjs` in a real browser.

## The plan buttons and the Floor Plans card (owner 2026-10-26) in short

- **What.** The owner keeps the `.takeoff` files in his OneDrive folder **Projects-Takeoff-Files** (a folder per project
  whose name starts with the project's number, e.g. "A568 - …"; a suffix number such as A524-B has its own; "Materials
  Catalog" is nobody's), and takeoff-web opens them from each person's own **Plans Archive** on their computer (or the
  plans kept on that device). A project whose takeoff folder holds at least one `.takeoff` file (at any depth) shows
  **📐** beside its Search result and **📐 Plans ↗** in its page's header (beside the progress chart, so on every tab),
  opening `https://barajas545.github.io/takeoff-web/index.html#plans=<number>` in a new tab. **Everyone who can see the
  project sees the button** (the owner's choice: what actually opens is up to the OneDrive sharing of the folder - the
  bytes never pass through the portal or the broker). The Takeoffs tab keeps its own "📐 Plans Archive (takeoff-web) ↗".
  The home page has a **Floor Plans** card (Projects, after Search) opening takeoff-web's `#plans` in a new tab, for
  everyone signed in but the agents account (the owner's D1 of 2026-12-19: `map/plans.js plansCardFor`).
- **How.** One more op of the OneDrive broker (DCR Desktop 2's `onedrive`): `plans_for` `{project_ids: [1 to 50 ids]}` ->
  `{projects: {"<id>": {number, plans}}, checked_at}` - the numbers read under the caller's own rules (a project they may
  not see, or a deleted one, is left out) and the count of `.takeoff` files in the project's takeoff folder(s), read with
  a folder-scoped **read-only** grant (setting `ONEDRIVE_TAKEOFF_ITEM_ID`). No file or folder name, item id or link comes
  back. `js/repo/onedrive.js` `plansFor` asks in batches of 50 and keeps answers five minutes in the page (Search asks again
  as one types); `js/pages/plan-buttons.js` fills the hidden slots a page draws (`data-plans="<id>"`) with one call for the
  whole page; `js/map/plans.js` builds the link, the button and the card's rule (pure).
- **Quiet when it cannot answer.** The takeoff folder not set up (503 `takeoff_not_configured`) or the function not
  deployed: no button and nothing said. Any other error (busy - its `Retry-After` is waited out -, offline, refused): the
  same - the page works as before. A broker without `plans_for` yet answers 400, so either side may go out first; the
  buttons appear once the broker has the op and the owner's read grant and `ONEDRIVE_TAKEOFF_ITEM_ID` are in place.
- **The security policy** does not change: the buttons and the card are links (navigations), and the broker is reached
  as before.
- **Tests.** `tests/p7-plans-*.test.mjs` (the client's body, batches, kept answers and error mapping, the button and the
  card per role, the slots; the demo's `plans_for` as every role - `tools/fake/p7-onedrive.js` has a made-up takeoff
  folder; the page sources); `tools/schema-check-p7-onedrive.mjs` checks `plans_for` against DCR Desktop 2's own
  `handler.ts` once it has the op (a line says the checks wait before that); `tools/e2e-p7-plans.mjs` in a real browser
  (Search and the project page as a field person and an admin, the card per role, the takeoff folder switched off in the
  demo with `localStorage` `dcr2-demo-takeoff` = `off`, 375 px phones, light and dark).

## The takeoff app inside the portal on phones and tablets (owner 2026-11-04, iPad package P3) in short

- **Why.** An iPhone or iPad home-screen app opens another site without an opener and in Safari (whose storage is not the
  app's), so the hand-over to takeoff-web on github.io cannot work there. So on a phone or a tablet (`map/plans.js`
  `handheld`: takeoff-web's own rule - an iPad that calls itself a Mac, an iPhone, Android) the takeoff app opens INSIDE
  the portal, in the home-screen app and in Safari alike: the portal's own copy of takeoff-web at `site/takeoff/`, in a
  full-screen frame (`js/plan-frame.js`). Computers keep the new tab to github.io (and their Plans Archive folder).
  `PLAN_FRAME` in `map/plans.js` switches it off (back to the tab everywhere, the home-screen app told to use Safari).
- **The copy.** `node tools/vendor-takeoff.mjs <takeoff-web checkout> <commit>` copies only the shipped files of that
  commit from git (never the working tree), writes a strict page policy into `takeoff/index.html` (this site only, the
  OneDrive host for a plan opened online, no inline script) and `takeoff/VERSION.json` (a sha256 per file;
  `tests/p8-takeoff-frame.test.mjs` checks them). It refuses an inline script; `--allow-inline-boot` was an escape for
  takeoff-web main f499435 only, whose copy never answers the portal's frame: the copy that ships is takeoff-web's iPad
  commit (its own `js/ui-mode-boot.js`, the embedded profile, the save to the portal) vendored WITHOUT it, and the tests
  refuse a copy made with the escape. The policy also says `form-action 'none'` (the app has no form). It reports, and
  never fixes, what the portal's code rules would say (the guard lists the copy's exemptions by file). `.gitattributes`
  keeps the copy byte-exact. Its own worker (`takeoff/sw.js`, scope `takeoff/`) keeps it offline; the portal's worker
  (v5) lets everything under `takeoff/` through.
- **The hand-over** is the computer's (`js/plan-handoff.js` `talk`: ptt-ready, ptt-open, ptt-renew/ptt-link,
  ptt-offline), with the frame's window and this site's origin as the peer; in the frame `ptt-open` also carries `who`
  (`map/plans.js whoWord`: an opaque 12-character word per person, never the id) so the app keeps one person's drafts
  apart from another's, and `plan` (`map/plans.js planWord`: an opaque 12-character word per plan - its project's
  number, folder and name, never them in the clear; the same for every version) so one plan copied into two lots'
  folders - the same name, the same bytes - never shares a draft (contract addendum 4 E4; the app's draft key is
  `<name>|<size>|@<who>|#<plan>`); the plan's name is the broker's, as typed (the owner's D2 of 2026-12-19). `who` is
  the word of the person who opened the plan, read before anything else is awaited (review R6-SD-3). The frame
  registers the copy's worker and waits for it before loading (else the app reloads itself under the portal's worker
  and loses the word).
- **Close** asks first while the app has unsaved changes (always the danger question, with any save in flight said
  after it), then has the app keep its draft (`TakeoffApp.saveDraftNow`, at most 3 s) before the frame goes. The
  portal's own dialog host is never made inert, so the question always takes taps.
- **Open on a phone or a tablet** puts the plan on the device first (the Plans Library's download, its green bar), then
  hands it over as a file; no room: it opens online and says so (and that a Save of a big plan may not work from
  there). The doors that led to the Plans Archive (📐, the menu's
  foot, Floor Plans, the Takeoffs tab) lead to the 📐 menu or the Plans Library there; a profile the gate leaves out
  (the agents account, a turned-off person) is told "Plans are not open to this account.".
- **Tests.** `tests/p8-takeoff-frame.test.mjs`; `tools/e2e-p7-plans.mjs` 4b walks a tablet through it in headless Chrome.
- **Plans for everyone (IM step 5; the owner's D1-D8 of 2026-12-19).** Plans and takeoffs open for everyone signed in,
  prices shown - the 📐 menu, the Plans Library, the home page's Floor Plans card and the frame: an admin, a manager, a
  lead, an accountant, a field person and a view-only person (who opens and looks, and never saves); never the agents
  account, never a turned-off person (`map/plans.js planFilesFor` / `plansCardFor`). Plan names are shown as typed
  everywhere (D2). Copies out are for everyone (D4): with no `canSave` the app's own Save goes to the share sheet or a
  download. Saving back follows "Can upload to OneDrive" (D5; below). The other money pages keep Sees prices / Sees
  financials as before (D6). `site/takeoff/` is the vendored takeoff-web 31d2839 (v39, the owner's OK of 2026-12-21)
  and the hand-over is exactly what it knows (v37's too: takeoff-web's js/core/portal-handoff.js is byte-identical):
  `ptt-open` carries no `prices`, `keepOnly` or `features` (D7). The device's plans are purged only
  for a person who may no longer open plans at all - a turned-off account, the broker's 403 once a fresh read of the
  profile says so (an older broker's 403 for lost prices purges nothing: review R1-FLOW-1) - never on lost prices (D8).
  Tests: `tests/p11-plans-all.test.mjs` (the role x device x project table, the posted `ptt-open` compared whole, the
  Files and Search rules, the purge, BOOT-1); `tools/e2e-p7-plans.mjs` 4d (vi) opens a plan as a field person and a
  view-only person on a tablet in the real app.
  A page that never starts (the v38 re-review's BOOT-1: a newer `main.js` beside an older worker's cached module does
  not link) is found by talk() looking at the frame's page until its ptt-ready (`plan-handoff.js bootLook`):
  takeoff-web's own line (`#oldAppLine`, its `js/ui-mode-boot.js` from v38 - the vendored copy's) is `old_app` at
  once, its page loaded without `TakeoffApp` is `not_started` ("The takeoff app did not start on this device. Open the
  plan again. ...") 3 s later - never the 90 s wait and its offline words. A working page is never idle there: p11
  holds that main.js sets `TakeoffApp` at its top level and that its module graph has no top-level await (Node's own
  check, `ERR_REQUIRE_ASYNC_MODULE`, with none of the copy's code run), for `site/takeoff/` and a later candidate copy
  named by `DCR2_TAKEOFF_CANDIDATE` (both must also carry v38's first-line mark and `#oldAppLine`: the vendored
  31d2839 does). v38's first-line mark (`window.__pttMainStarted`) is not read: main.js sets it and `TakeoffApp` in
  one run, and the frame's page shares the portal's event loop, so on a loaded page the mark without `TakeoffApp` is a
  main.js that threw - `not_started` as well, never a slow app (the v38 review's BOOT-1, 2026-12-20).
  `tools/e2e-boot1.mjs --old-app <dir> --not-started <dir> --whole <dir>` shows both on mixed temp copies (made by
  `tools/vendor-takeoff.mjs --out`: `--old-app` a v38-or-later copy (today the vendored 31d2839, v39) whose
  `js/ui/reports.js` lacks the export `openReportCenter`; `--not-started` the same with the v37 copy's (af87978)
  `js/ui-mode-boot.js`; `--whole` the copy as vendored - the recipe is in the tool's header), a `main.js` that marks
  its first line and then throws, and slow pages that are not taken for either.

## Saving a plan back from a phone or a tablet (owner 2026-11-04, iPad package P4) in short

- **Who and when.** A plan opened in the frame from the Plans Library (as a file) is offered a save back (`canSave` in
  `ptt-open`) to an admin, or a manager, accountant, lead or field person with "Can upload to OneDrive", prices or not
  (the owner's D5 of 2026-12-19: `map/plans.js canSaveBack`; the broker asks the switch alone) - never a view-only
  person, the agents account or a turned-off person - and only while the plan's record says the broker takes it: `saveBack`, the latest
  `plans_list` / `plan_link` answer's `save_back` (contract addendum 3 D1), kept on the record (offline: the last one
  known). That is the broker's own switch, `ONEDRIVE_PLAN_SAVE` (off by default; `only:<DCR number>,...`; `all`): an
  older broker never says `save_back`, so nothing is offered. `PLAN_SAVE_BACK` in `map/plans.js` stays the portal's own
  kill switch (nothing offered, nothing sent).
- **Kept first.** The app's Save comes as `ptt-save` (from the frame's own window, this site, the word, `req` of at most
  20 characters, `size === file.size`); the Plans Library's worker copies it into a NEW file of its own (op `spool`,
  8 MiB slices, never the whole file in memory, MAGIC and size checked), the record gets `local`, and only then is the
  app told `kept`. The save opens from the device from then on (with no signal too) and nothing downloads over it.
- **Then sent.** The Files tab's uploader sends it straight to OneDrive (`plan_save_session` with the plan's file name,
  the upload address in memory only), the screen held awake and the rows saying "keep this screen open"; a send that
  does not finish goes again later by itself (Search, a project, the Plans Library) or at Retry. OneDrive's version
  unchanged since the device got it: the save REPLACES the plan (OneDrive keeps the old one in its version history)
  and its bytes become the device's copy with no download (OneDrive's hash of them, given later, is taken without a
  download too). Changed in the office meanwhile: the save becomes a separate file beside it, `<stem> - iPad
  YYYY-MM-DD HHMM.takeoff`, the person is told, and nothing is overwritten.
- **Never over an office save, even one that lands during the upload** (contract addendum 2; DCR Desktop 2's broker
  since the review round). A replace is deferred: every chunk answers 202, and the broker's `plan_save_commit` (the
  session's upload address handed to it from memory, for that one call) commits it onto the plan only while the plan
  still has the tag the session was made with - else the SAME upload becomes the copy beside it, or (Microsoft
  refusing that: `plan_changed`) the save is sent again at once as a copy. A desktop save that made the plan a new item
  (the old one moved into Backups) is found by the plan's name: a copy beside it, never a save stuck on the device.
  The spool worker computes OneDrive's quickXorHash of the save from its own slices (`js/quickxor.js`, a mirror of the
  broker's `quickxor.ts` and its vectors; `local.hash`) and sends it to the commit and to `plan_save_done`: with
  OneDrive's own hash it is the proof - a byte-identical re-save is saved, an office save of the same size is not. A
  save whose last answer was lost is settled with its ticket (the broker takes it 30 days) and the hash, and past that
  by the hash alone in `plans_list` - never sent again as a copy of itself. A broker refusal (400) and a second
  `not_saved` wait for the person instead of sending the whole plan again by itself.
- **Every replace checked by the plan's version history** (contract addendum 3; DCR Desktop 2's broker since its repair
  round). Microsoft documents no atomic commit of a deferred session on a work or school OneDrive, so after the commit
  (its PUT, or - refused - its zero-length POST) the broker reads the plan's versions: this save the newest with the
  base right under it is `verified: true`; any other version under it (an office save the commit crossed) is put back
  and the save is sent again as a copy; no history to read is `verified: false` (the go-live self-test looks for that
  line). Since the broker's repair round 2 it puts a version back only on the hash's proof (the save's hash and
  OneDrive's; until OneDrive has its hash the broker answers 503 and is asked again), and a restore Microsoft refuses or
  a moment's trouble reading the history is 503 too - asked again, never taken as done. A last chunk that answers 200 /
  201 with the file (OneDrive did not wait for the broker) is never adopted: the commit is asked with `landed: true`
  and only checks; a session found gone after its last byte is asked of the broker's commit too, never of
  `plan_save_done`. A LATER page (the one that sent it closed before the commit's answer; the upload address is never
  kept) settles a deferred replace with `plan_save_done` and the hash: the broker checks it there the same way (a
  crossing put back is its 409 `not_saved`: the session is over and the save goes again, as a copy), and the portal
  adopts such a replace only when the answer carries `verified` (`map/plan-library.js uncheckedReplace`). An older
  broker's answer without it is never adopted: the save waits, its session kept, at least 30 minutes and never final,
  and the row says "This save reached OneDrive, but the portal's OneDrive connection could not check yet that it did
  not cover an office save. It stays on this iPad and is checked again later." A copy made because OneDrive would not
  replace the plan (`plan_changed` `why: "refused"`) is told without blaming anyone: "OneDrive would not replace the
  plan, so your work was saved as '<name>' next to it - nothing was overwritten." (the takeoff app is told "sent",
  never its "copy" news, whose words say the office saved); a changed plan keeps the copy words (an older broker with no
  `why` - or a `why` this page does not know - gets the unproved words since contract addendum 5, below). A kept save without its hash (the spool could not load `js/quickxor.js`) is hashed again in a second
  worker pass before it is sent or settled; one the broker settles only with a hash (`not_saved` `need: "hash"`, a
  deferred replace past 48 hours) is never settled without it - it waits and is tried again. The broker's switch turned
  off after a save was kept (503 `save_back_off`) and a broker older than this page (400 `invalid` for the field `op`:
  "not deployed") wait at least 30 minutes and are never final. The switch's row says "Saving back to OneDrive is turned
  off for now - this save waits on this iPad."; a "not deployed" row is the usual failed row with the reason: "Not sent
  — tap to retry (The portal's OneDrive connection does not take plan saves yet. The save stays on this iPad and is sent
  later)".
- **Only what the broker proved** (contract addendum 4; DCR Desktop 2's broker since its repair round 3). A replace is
  never started, committed or settled without the save's hash: a save neither the spool nor the second worker pass
  could hash waits on the device - no session, at least 30 minutes, never final - and its row says "This save is
  getting ready to send - it waits on this iPad." (a copy may go without one). When OneDrive gives no hash to prove a
  crossing, the broker puts nothing back and answers `why: "unproved"` (and logs a line for an admin): the save goes
  again as a copy and the person is told "Your work was saved as '<name>' next to the plan. OneDrive could not show
  whether your iPad's version went over an office save - if someone saved this plan in the office while your iPad was
  sending, ask them to check the plan's version history in OneDrive." - never "nothing was overwritten" (the takeoff
  app is told "sent", and a later Save of it, or its resend, keeps those words). A replace adopted that nobody could
  check against office saves - the broker's `verified: false` (no history), or one found by its hash alone because its
  ticket no longer unseals (past 30 days, or the broker's client secret rotated) - is told "Your save is in OneDrive: it
  replaced the plan there. It could not be checked against office saves this time - if someone saved this plan in the
  office while your iPad was sending, ask them to check the plan's version history in OneDrive." And a settle or a
  commit the broker answers 503 with a Retry-After (its check waiting on OneDrive) is asked again on a timer while the
  page is open - at the Retry-After, at least 30 s - one timer per save, stopped when the page hides or the send
  settles.
- **The check's own wait, and a newer office save on top** (the final checker's round 3b; DCR Desktop 2 9969d61). The
  broker's version check marks its own 503 - OneDrive has no hash of the plan yet, or the office's save is not put back
  yet - with `why: "checking"` (Retry-After 30); OneDrive busy before anything was committed carries no such why. That
  is a state of its own here, never a failure: the row, the frame's bar and the takeoff app ("checking") say "Your save
  is being checked against office saves in OneDrive - keep the portal open; there is nothing to do. It stays on this
  iPad meanwhile.", the frame's Close asks "Still checking in OneDrive", no failure is counted, its session is kept,
  and it is asked again - the uploader's tries, then the timer, and again when the page is in front after it hid. It
  never says the save is in OneDrive (during the hash wait only a version of its size is known to be there). A newer
  office save landing on top of an iPad save that went over an office save (the check could not finish at once, or the
  page closed) is the broker's `why: "unproved"` now (THE PRINCIPLE over CONTRACT-3 D2's "the same 409"), from the
  retry, from a commit about to make the same upload a copy, and from a later page's `plan_save_done` - told in the
  unproved words above, never "nothing was overwritten"; and Microsoft's 412 to a commit is decided on a fresh walk (a
  second request of the same save, its retry while the first still ran, is checked and answered replace - never the
  same bytes as a copy). A copy's news to the takeoff app carries the copy's own plan word (the word this site opens
  that copy with), so the work done after the save comes back from the copy (takeoff-web d1cbf16) - never offered on
  the plan again.
- **Plain words only on proof, one commit at a time** (contract addendum 5, the closing round; DCR Desktop 2 48dc59e).
  The broker now answers a deferred replace's plain ends - the copy, "changed", "refused", a plain `not_saved` - only
  on its proof that the plan never held this save (it reads the WHOLE first page of the plan's versions and asks that it
  reach back to the ticket); everything else is `why: "unproved"` (ten office saves on top of a crossing, a desktop save
  during the send, a same-size office save crossed). Here a `plan_changed` whose `why` this page does not know, or
  with none, is "unproved" too (`map/plan-library.js copyWhyOf`; the copy words and the refused words only on the
  broker's "changed" and "refused"), and so is a `not_saved` with a `why` it does not know (`notSavedWhyOf`).
  A crossing whose restore Microsoft keeps refusing is "being checked" for the broker's 30 minutes, then `why:
  "not_put_back"`: the save goes again as a copy, the mark stays with it, and once the copy lands the person is told
  "Your work was saved as '<name>' next to the plan. Your iPad's version went over an office save and OneDrive would not
  put the office save back - ask the office to restore it from the plan's version history in OneDrive." (the takeoff app
  hears "sent"). Every 503 the broker marks `why: "checking"` is the check, whatever its code; one it does not mark
  stays as before. And a send's `plan_save_commit` / `plan_save_done` go one at a time - this page's own queue, a Web
  Lock per send (`dcr2-plan-ask:<a short hash of the ticket>`) across windows, and in every browser the send's own mark
  in its record (`asking`, written before the request and cleared by the broker's answer, in one transaction): after an
  answer that never came back (no connection, a timeout, the gateway's own 5xx, a page that closed or slept
  mid-request) the next ask for that send - in any tab, the person's Retry included - waits until the broker's longest
  run is over: Supabase's documented Edge Function wall-clock limit, 400 s on paid plans (150 s free), plus 20 s
  (`ANSWER_LOST_MS`). Meanwhile the row and the bar say "OneDrive's answer about this save has not reached this iPad
  yet - the portal asks again in a few minutes. Keep the portal open; there is nothing to do. It stays on this iPad
  meanwhile." - never "not sent"; the timer asks then.
- **A send that may have landed is settled first** (contract addendum 6, the last repair; DCR Desktop 2 e1fd4c4). Once
  every byte of a deferred replace went up, its session may hold bytes that landed on the plan (an earlier commit whose
  answer was lost, OneDrive committing at the last chunk, the broker's check begun). So a commit the broker refuses -
  401 (an expired sign-in, the gateway's "Invalid JWT" too), 403, 400, 404 or any other final code - keeps that session.
  The next send settles it with `plan_save_done` and the save's hash before any new session, and the person is told
  "Your sign-in to the portal has expired - sign in again. Your save is kept on this iPad and waits: it may already be in
  OneDrive, and the portal checks it there before anything is sent again." (for a 403 or 404: "This account cannot send
  this plan to OneDrive just now - ask the office." in front of the same sentence). While the broker still cannot settle
  it, it waits in those words; it is never final, and the takeoff app hears nothing new. A save is never adopted while
  another session of it that no broker answer settled is still open, so the office's "nothing was overwritten" words
  only come from the broker's proof. Once a send got the broker's check (its 503 `why: "checking"`), its later 503s are
  the check too, marked or not, until the broker answers anything else: the uploader's job stays in the check, and a
  later page reads the send's own mark (`checking` in its record). And a gateway's 5xx is a lost answer whatever its
  body says: only a body that names one of the broker's own codes (`repo/onedrive.js` CONTRACT, the error's `broker`
  mark) is the broker's answer, so a 504 `{error: "Gateway Timeout"}` waits the broker's longest run like any other.
- **Limits** (listed under the program's stopping rule, contract addendum 6 H5; DCR Desktop 2's `docs/ONEDRIVE.md` 18c
  lists the broker's):
  - The takeoff app's own words (takeoff-web 31d2839, `js/core/save-route.js` portalNewsWords) are a little stronger
    or weaker than what the portal knows in three cases. "checking" says "Your save of <plan> is in OneDrive and is being
    checked against office saves" also while the broker waits for OneDrive's hash of a version that only has the save's
    size. "failed" says "the portal's Plans Library sends it again" also for a failure that waits for the person's
    Retry (not found, too large, the kept copy lost, the base not matched, refused, not saved twice). "sent" after an
    unproved, not put back or refused copy says "The portal sent <plan> to OneDrive.", naming the plan, not the copy. And
    while a save waits for a lost answer or to be settled (an expired sign-in), the app hears nothing new, so its last
    line stays ("The portal is sending <plan> to OneDrive — 99%. It is saved on this iPad."). In every case the portal's
    own bar over the app and its row carry the exact words.
  - A request that never answers and never errors (no answer, no timeout) keeps that send waiting in that page until
    the browser ends it. Nothing is asked twice meanwhile: another tab waits too (the send's Web Lock while the request
    holds it; without Web Locks, the send's mark for the broker's longest run). The row keeps its last words.
  - A device clock set back by more than a minute ends the wait after a lost answer early (a mark further ahead than a
    minute holds nothing), so a commit may overlap one still running in the broker. The broker's checks cover overlapping
    commits (verified, or "unproved" with its admin line), so the words stay honest.
  - A deferred replace whose ticket no longer unseals (past 30 days, or the broker's client secret rotated) and whose
    bytes are not found by their hash is over, as before; the next send goes on in the plain words of whatever the
    broker answers it. Rotate the secret on a day nobody saves from an iPad (`docs/ONEDRIVE.md` section 12).
  - A send's "checking" is sticky until the broker's next answer that is not a 503 - and that includes the broker's own
    retryable 5xx (502 `onedrive_failed`, 500) and the gateway's 401. A deferred replace whose check said "checking",
    then got one of those, then only 503s without `why` until the uploader's tries ran out (six or more in a row) ends
    as "Not sent — tap to retry", although its bytes may be on the plan. Nothing is lost: the save stays on the iPad
    with its ticket, and the Retry settles it first (`plan_save_done`), so the broker's check decides the words.
  - After a gateway 401 kept an unsettled save ("Your sign-in to the portal has expired - sign in again. Your save is
    kept on this iPad and waits ..."), a broker 503 `busy` without `why` after the person signed in leaves that
    sentence on the row and the bar until the next answer. Only the sign-in clause is stale; nothing is lost and "not
    sent" is never shown.
  - On a phone held sideways (844x390) the takeoff app's start card (309 px) is taller than the room above its foot bar
    (264 px). Since takeoff-web c58dc44 it stops at the bar and scrolls, so the last lines of "Plans come from the portal
    ..." are cut off at the bar's edge until the person scrolls; both buttons stay in sight. Upright, and on every iPad
    size, the card fits. (Seen scrolling by finger in headless Chrome only: its scroller has pointer-events: none and
    only the card takes the drag; not yet tried on WebKit.)
  - Work started in the takeoff frame while a plan is on its way (a blank sheet, a PDF) is asked about when the plan
    arrives ("The plan from the portal is here"; Cancel keeps the work). The portal does not hear that answer: after a
    Cancel the bar over the frame (an online open's note) and, once the frame closes, the 📐 menu's line still say how
    the plan opened. The takeoff app's own words say it was not opened.
  - A dialog of the takeoff app still open when the plan arrives (Add Blank Sheet, say, before its Add) is not asked
    about: the plan opens under it, and its Add then puts the blank sheet into the plan (seen as a third sheet; Undo
    does not take a sheet out, so delete it). Older than the question; it needs the dialog open at that very moment.
  - A Save in the takeoff frame with nothing changed is still handed to the portal and sent: the takeoff app writes the
    file afresh (its `project_modified` stamp is the save's time; no measurement's label text is rewritten unless that
    item is edited), so OneDrive gets a new version of the plan that differs only in that stamp - or, when the office
    saved the plan meanwhile, a `<stem> - iPad YYYY-MM-DD HHMM.takeoff` copy with no work of the person's in it.
    Nothing is ever written over the office's save.
  - None of this has run on WebKit or a real iPad here (headless Chrome with a tablet's user agent): the go-live run on
    the owner's iPad covers it.
- **Save after Save in one opening.** The frame stays open and the app may Save again and again: each save goes against
  the version the app's work was done on (`map/plan-library.js` `saveBase`) - so a newer version the portal downloaded
  while the app was open never turns older work into a replace (it becomes a copy), the next Save after a copy goes on
  in that copy, and a base OneDrive first named `sm:` is sent against its hash of the same bytes. While a save is kept
  the app hears `keeping` (pct) at most every 2 s, from the spool worker's own progress, so a big plan never runs out
  its 2-minute wait. The file the app was handed is never removed while the frame is open (a Web Lock
  `dcr2-plan-rd:<file>|<word>` other windows see), and goes once the frame closes when no record names it (no week's
  grace on this route: the frame is followed exactly, so plan-sized copies never pile up).
- **Rows.** The Plans Library and the 📐 menu say Saved on this iPad / Sending 45% / Sent / Saved as a separate file /
  Not sent — tap to retry, with Send now / Retry (only for a person who may save back; anyone else's row says why it is
  not sent). A purge (a person who may no longer open plans at all - never lost prices, D8) takes the saves waiting here
  too, and - for a
  person who opened the takeoff app in the frame here - on this site the takeoff app's own drafts (`ptt-drafts`) and
  kept copies (`plans-kept`) - also for a person with plans here when stores that only `/takeoff/` opened as a page of
  its own writes are on this site (`ptt.keptPlans.v1`, `plans-kept`, `ptt-plans-archive`); never for a person with no
  trace here. The page says how many plans and unsent saves went, and what became of the takeoff app's stores:
  "was removed", "is removed once the takeoff app closes", or "could not be removed now - the next online page tries
  again". A second window's Save never replaces another opening's waiting save (it is refused in one plain clause - the
  app says "Not saved: the portal did not take this save (<why>). Your changes are still in this window - use Save a
  copy to Files to keep them.", and its draft is offered back on reopening as an earlier version's), and a passing
  storage error never counts as a lost save.
- **The go-live, in order - broker first** (contract addendum 3 D1 and D6; DCR Desktop 2's `docs/ONEDRIVE.md` 18c
  "Order of the day" says the same; each step with the owner's OK):
  1. DCR Desktop 2 deploys its broker with `ONEDRIVE_PLAN_SAVE` NOT set: off for everyone (every save answers 503
     `save_back_off`, `save_back` is false everywhere, and this site offers no save back).
  2. The owner's write grant on `Projects-Takeoff-Files` (ONEDRIVE.md 18c, steps 1-6). Before it a save answers 503
     `onedrive_not_authorized` and just waits on the device.
  3. `ONEDRIVE_PLAN_SAVE=only:A000T1` (ONEDRIVE.md 18c, step 7 - the made-up plan lives in an `A000T1` folder inside
     `Projects-Takeoff-Files`; several projects take commas, `only:A000T1,A000T2`: a space instead is not understood
     and keeps the save back off).
  4. Publish takeoff-web and this site the same day: the save back shows only on A000T1's plans, only for price people
     with Can upload to OneDrive. (Published before the broker, this site offers no save back at all: the older
     broker's `plans_list` says no `save_back`, so the frame never gets `canSave` and nothing is kept to send. Only a
     save kept while a newer broker was on, meeting an older one later, would wait as "not deployed" - 400 `invalid`
     for the field `op`, never final. The broker goes first all the same.)
  5. The go-live self-test, lines 1-10 of ONEDRIVE.md 18c, on A000T1 (line 10: with `only:A000T1`, a price person sees no
     Save to OneDrive on any other project's plan).
  6. `ONEDRIVE_PLAN_SAVE=all` only after every line passed.
- **Tests.** `tests/p7-library.test.mjs` (the rules, and the library over a made-up phone: `tests/plan-device.mjs` with
  the REAL worker), `tests/p8-plan-save.test.mjs`, `tests/p7-onedrive-repo.test.mjs`, `tests/p7-onedrive-upload.test.mjs`;
  `tests/p8-quickxor.test.mjs` (the broker's vectors, a port of Microsoft's C#, and the broker's own module when DCR
  Desktop 2 is on the machine); `tools/schema-check-p7-onedrive.mjs` runs these parts over the REAL broker (the
  deferred commit, an office save during the upload, a desktop-style save, an identical re-save, a lost commit answer;
  and since the broker's repair round the switch, the version check - a crossing put back, landed, the POST commit,
  both commits refused, no history - and need hash; since its repair round 2 an office save between the POST commit's
  own walk and its POST, a later page's `plan_save_done` checking a crossing OneDrive made at the last chunk, a restore
  refused and the history listing in trouble; since its repair round 3 no deferred replace without the hash, the
  "unproved" ends with the Retry-After before them, a retried commit Microsoft keeps usable checked instead of copied,
  and an identical re-save found landed without its commit; since the final checker's round 3b the check's own 503 with
  `why: "checking"` read as the check, a newer office save on top answering "unproved" from the retry and a later
  page, and two commits of one save overlapping answered replace; since its repair round 4 ten and twelve office saves
  on top of a crossing "unproved", a restore refused for good ending `not_put_back`, the listing's 503 after a commit
  marked "checking" while one before any commit is not, and the device's own double commit verified; since its repair
  round 5 a crossing's restore that went through but answered a gateway's 504 or nothing - one POST, read from the
  history again: the plain "changed", and past the 30 minutes the plain `not_saved`, never `not_put_back` - and one
  that did not go through answering 503: the check, then `not_put_back` at the bound);
  `tools/e2e-p7-plans.mjs` 4b drives the REAL vendored takeoff app in the frame (a made-up but real .takeoff as the
  demo plan): its own Save is kept, marks the project saved, is sent (the broker's commit) and adopted with no
  download, and after an office save the next one becomes a copy, said in both; 4d: an office save during the upload
  and a desktop save become copies, an identical re-save is saved, a second tab's Save on the same plan is refused
  while the first's waits, Close while dirty during a send keeps the draft (offered again on reopening), and a second
  price person on the same tablet is not offered the first's draft, and the refused second tab's work is offered back
  on reopening as an earlier version's; 4e: the broker's switch off (no Save to OneDrive offered: the share sheet) and
  `only:A267` (offered on A267's plans, never A524's), OneDrive ignoring the deferral with an office save during the
  upload (the office save stays the plan, the work a copy in the copy words), the PUT refused (the POST commits it),
  both refused (a copy in neutral words) and an office save between the POST commit's own walk and its POST with its
  If-Match ignored (put back, a copy in the copy words); 4f: a save the iPad cannot hash waits with no session and goes
  once it can, "unproved" (a copy, never "nothing was overwritten"), no history (the unchecked words), and the house
  model in two lots' folders keeps one draft per lot; 4g: the broker's check waiting on OneDrive said as a check on the
  bar, the row, the app and Close's question, a newer office save meanwhile ending "unproved", and a copy's own plan
  word - the work after the save offered on the copy, never on the plan; 4h: twelve office saves on top of a crossing
  ("unproved"), a restore refused for good ("not put back", the office asked to restore it), and two tabs with one save
  (one commit at a time; after a lost answer neither tab asks again before the broker's longest run is over); 4i: a lost
  commit answer, then a 401 on the retry - kept and waits in those words, and signed in again the settle runs first and
  the words follow the broker's proof (the replace it was, verified); 4c: prices
  without the upload switch saves to the share sheet only. The demo broker (`tools/fake/p7-onedrive.js`) answers as the real one (deferred commit, the switch and
  `save_back`, the two commit forms, the version check and restore as DCR Desktop 2 e1fd4c4 has them (one restore POST, a
  lost answer read from the history again) - `plan_save_done`
  checking a deferred replace too, a restore only on the hash's proof and only onto a version proved not this save,
  its 503s (every one after the bytes may be on the plan with `why: "checking"`), `need: "hash"` at any age, the plain
  ends only on the proof that the plan never held this save (the whole first page of the versions, reaching back to the
  ticket; the plan read again after a refused POST), "unproved" otherwise, `not_put_back` after a restore's 30 minutes,
  the device's own double commit verified, the retried commit checked before a copy, a 412 decided on a fresh walk, an
  identical re-save found landed -, `landed`, `why`, the real hash of what it is sent, the name, 30-day tickets) and has the hooks `desktopSave`, `duringUpload` (an office save, one of the save's own size, or a desktop save),
  `refuseCopyCommits`, `hashed`, `setPlanSave` (or localStorage `dcr2-demo-plan-save` in a browser; the demo's
  default is `all`), `graphModes` (`deferCommit`, `putCommit`, `putIfMatch`, `postIfMatch`, `postStatus`, `versions`,
  `versionsStatus`, `versionsPage`, `restoreStatus`, `restoreLost` - a restore that goes through and answers 504 / 503 /
  nothing -, `hashes`, `afterCommit`), `betweenWalkAndCommit` (an office save, or `"self"`: this
  very session committed by the device's other request just then), `passTime` (the broker's clock
  ahead: OneDrive's 30 minutes without a hash), `addPlanFile` (a plan copied into another lot's folder), `versionsOf` and
  `logLines`; `DCR2Demo.setUploadDelay(ms)` makes the demo's uploads slow.

## Rules for every page

- The `Content-Security-Policy` meta tag of `index.html`, word for word, first in `<head>` after
  the charset. No inline `<script>` and no `on…=` attribute: scripts are files, handlers are
  `addEventListener`. Inline `style` is allowed. `script-src` names the one library file
  (`…/@supabase/supabase-js@2.117.2/dist/umd/supabase.js`), never the whole of jsDelivr (which serves
  anyone's npm or GitHub code); a page that needs another library (Leaflet 1.9.4 on the tasks map) adds
  its exact file there. `worker-src` has no CDN.
- `<script src="js/config.js">`, then the pinned supabase-js
  (`https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js`, `defer`),
  then the page's `<script type="module">`. Every CDN script names an exact version.
- Browser-side names are Portal 2's own: session `dcr2-auth`, cache `dcr-portal2-v<n>` (`site/sw.js`, its first line; the tests
  read it from there), IndexedDB
  `dcr2Uploads`, drafts `dcr2JrnDraft:<profile>:<project>`, theme `dcr2_theme`, city cache
  `dcr2CityGeo`, Site Photos' last job list `dcr2CaptureJobs:<profile>`, locks
  `dcr-portal2-single-instance`, `dcr2-upload-queue` and `dcr2-journal-drafts`, My Assistant's drafts `dcr2:myAssistant.draft.v1:<profile>`. Never the old portal's
  names. Every name a page writes has its line in `js/kept.js`: what it is and when it goes (signed out, the sign-in ran out,
  another person on the same phone).
- The sign-in form ships inert (a disabled fieldset, `method="post"`, no `name` attributes) and only
  its script enables it: a press before the script has loaded sends nothing. The service worker keeps
  the site's files under their path only, never with a query string.
- The journal never loses what was typed: drafts stay on the device until the entry row exists (the
  home page, Site Photos and the project page create entries written with no signal, even after the
  app was killed), only the fields a person changed are sent, and someone else's change of the same
  entry is taken in ("Use mine" for a field both changed).
- Signing out ends this device's session only, and turns this device's phone reminders off for that
  person first (a shared phone never shows their task titles afterwards). Amounts in free text are masked
  on screen for people without the prices switch (display only); a push never carries one (the push
  function masks every title and body).
- Test data is made up (`@demo.test`, `@example.com`, 555-01xx numbers, A267 as the sandbox). No page
  names A267 to people (it is not in the live database).
- The top bar is one row on every desk width: when the links do not fit (a long name, people online,
  the office roles' eight links) it first drops the words "DCR … Portal" beside the logo, then folds the
  links into the ☰ menu (`common2.js fitTopbar`, measured, not a fixed width); below 861 px the menu
  is always used.
- A page that needs another CDN library names its exact file in its own `script-src` and nowhere else
  (`tests/core-site-guard.test.mjs PAGE_LIBS`): today the two Time Sheet pages and jsPDF, and the tasks
  map and Leaflet (with its integrity hashes). A page that talks to another host names it in its own
  `connect-src` and nowhere else (`PAGE_CONNECT`): today `project.html` and the OneDrive host (Part 4).
- The service worker precaches every page with everything it loads (`tests/core-sw.test.mjs` checks the
  whole import graph), so the installed app also opens offline from a cold start; a new page or module is
  added to `SHELL` in `site/sw.js`, or to `tests/sw-not-kept.mjs` with the reason a phone does not keep it (money,
  the office's editors). **Every publish that changes a file under `site/` takes the next cache name**, a roll back too:
  a page load takes all its files from one version by that name (`tools/publish.mjs` refuses otherwise).
- Nobody waits for ever: a page's files and the sign-in check are waited for 2.5 seconds, then the page opens with what
  the device has kept; a tab whose code or data does not come says "The signal is weak" with Try again.
- Words people type go through `ctx.words("<kind>")` on the project page (`js/map/shown-words.js`), never through a mask of
  the page's own: a kind that is not in its table is an error.

## The project page's shell (Portal = Desktop, step PP1) in short

- The tabs are DCR Desktop 2's, in its order (`dcrdesk/ui/pages/project/workspace.py`); `tests/pp1-tabs.test.mjs` reads that
  file when `DCR_DESKTOP2_DIR` names it. Expenses and Payments became the parts Costs and Bills of **Money**, what the client
  owes is **Invoices**, Mailing is **E-mail**, Log is **Activity** and Tasks is **Open tasks**: the two are no tabs any more,
  they stand beside the page.
- A section stands beside the page from 1,500 px (from 1,260 px when pinned), over it from the right between 700 and that,
  and fills a phone above its bar. Which one, open or closed, the pin and the width are remembered by account on the device.
  Closing one never loses typed words: a dot says that they wait. `map/project-tabs.js` holds the widths and the four places
  of the thumb's bar by role; "+" offers what the person may add.
- "Save now" is gone (the page saves by itself; Cmd/Ctrl+S does it at once), "+ New project", the old portal, the day report
  and copying are in "⋯". The keys are listed by "?".
- Every old link opens what it meant and the address becomes the new one: `?tab=` with Desktop's words and the Portal's old
  ones, `?side=` for Activity and Open tasks, `&part=costs`, `&log=`, `&task=`, `&estimate=`, `&item=`, `&folder=`... A person
  who may not see money gets the Overview and the reason, and no money code is fetched.
- **Activity** has Desktop's days, newest first (`map/activity-view.js`), the chips count and choose the kinds, "Open to-dos"
  leaves those, and the words are looked for as they are shown (an amount this person does not see is not found either). A
  note is kept on the device from the first letter until it is sent; one whose answer got lost is looked up before it is
  sent again. The usual steps come from Settings in Desktop.
- **Open tasks** has the project's tasks and, under them, the to-dos of Activity. "⋯" (also a long press or a right-click)
  offers what the person may do: change, hand over, delete, and the same on My Tasks. The Change sheet stays right while
  somebody else saves the same task: boxes nobody touched take their words, a touched one shows theirs under it, and Save
  asks only about a box that both changed (`map/merge.js`).
- When a right is taken away while a page is open, the page opens again with the rights of now; words that may not be sent
  any more are shown once, to copy, and removed from the device when that box was closed with its button or the words were
  copied (`js/pages/kept-words.js`).
- An amount in a project's own words (name, address, city, client, tags) is hidden without prices on every page that lists or
  names projects, in the searches and in what Site Photos keeps: a page masks the projects as it reads them
  (`map/projects.js` shownProject). `tests/pp1-whole-pages.test.mjs` opens those pages with such amounts, and fails for a new
  page that reads projects without it.
- The Board's log entry belongs to its project and a note of the Progress chart to its item: another one may be opened while
  it is on its way, it is sent once, and how it ended is said with its name.
- A tab's code is fetched when it is opened. The phone's Back closes the top sheet first (`js/pages/layers.js`), and asks
  before typed words are lost.

## Publishing (go-live)

Portal 2 needs the database change M1 (`20261020000100_portal2_foundation`, in DCR Desktop 2), the
`admin-users` function with CORS and the temporary-password flag, and DCR Desktop 2 2.14.0 on every
office PC the same day. Every live step waits for the owner's OK.

**P2 (timesheets) go-live, in order, each live step after the owner's OK.** The site calls M2's tables
and functions, so the database goes first (pushed before M2, the timesheet pages say the website and
database do not match; Settings and the home page carry on).

1. Both repositories committed; the offline checks green (DCR Desktop 2 suite, PGlite, `rehearse_p2.mjs`;
   here `node --test`, `schema-check`, `check-pages`, `e2e-demo` with its P2 walk).
2. A backup from today (Supabase → Database → Backups), then database change M2
   (`20261021000100_people_timesheets`): `npx supabase db push` from DCR Desktop 2.
3. DCR Desktop 2 2.15.0 on the office PCs (2.14 keeps working; 2.15 adds Users → Employees & crews).
4. The employee and journal imports (DCR Desktop 2 `tools/legacy_import/README.md`, "Portal 2 phase 2",
   steps 0–5), then in Employees & crews link each account to its employee and set each lead's crew.
5. Push this repository's `main` (the workflow runs the tests and publishes `site/`).
6. Try it on the test project **A000T2** ("Portal 2 test (delete later)"; A267, the old portal's sandbox,
   is not in this database): a day on the phone page, Team Sheets shows it live, confirm, change an hour
   in a second browser (the tick goes stale, the old fingerprint gets 409), withdraw, the Time Card, the
   PDF; then delete the test rows.

The crews keep filing hours in the old portal until they switch to Portal 2, on a Saturday the owner
picks once it is ready (texted hours need DCR Agents 2). The old hours are not imported (owner's
decision 2026-10-20): they stay in the old portal.

**P3 (tasks and phone reminders) go-live, in order, each live step after the owner's OK.** The full
runbook with every command and the expected counts is DCR Desktop 2's `tools/legacy_import/README.md`,
"Portal 2 phase 3" → "Phase 3 go-live: everything, in order". In short:

1. Both repositories committed; the offline checks green (DCR Desktop 2: the suite, PGlite, the Edge Function
   tests including the push function's, the self-test, `rehearse_p3.mjs`; here `node --test`,
   `schema-check` (it runs `push2.js` through the real push function over the real migrations),
   `check-pages`, `e2e-demo` with its P2 and P3 walks). The owner decides about the old portal's agent tasks
   (import them, the default, or leave them there).
2. A backup from today.
3. Database change M3 (`20261022000100_tasks_push`): `npx supabase db push` from DCR Desktop 2; the check
   gate query `select set_config('role', 'service_role', true) as push_can_set_role` must answer
   `service_role` (an error 42501: stop).
4. The `push` function: `npx supabase functions deploy push --use-api`, then its keys with
   `node tools/push/vapid.mjs --project-ref <ref> --yes` (DCR Desktop 2; prints the public key only).
   Portal 2 asks the function for the public key, so nothing changes here.
5. DCR Desktop 2 2.16.0 on every office PC the same day.
6. The invites and account links (each person who has old tasks needs an active, linked account first).
7. A fresh read of the old portal's open tasks, the build and the rehearsal; then the import (`tasks.sql`)
   and its verify queries.
8. The owner marks each moved task done in the old portal ("moved to Desktop 2", `tasks_closeout.md`).
9. Push this repository's `main` (the workflow runs the tests and publishes `site/`).
10. Smoke test on **A000T2** (never A267): reminders on an Android phone and on an iPhone from the Home
    Screen app, "Send me a test notice"; a task given to someone else on A000T2 reaches their phone and the
    tap opens `my-tasks.html?task=<id>`; an update and Mark complete from the phone show in DCR Desktop 2; a
    phone whose site data was cleared (reminders not turned off) is pruned on the next notice.
11. Delete the smoke test's tasks (DCR Desktop 2 → the task → Delete task). Tell the crews: Add to Home
    Screen, turn reminders on (the old portal's subscriptions cannot move).

**P5c (office lists, sales tools, the public subcontractor form) go-live, in order, each live step after the owner's
OK.** The full runbook with every command and the expected counts is DCR Desktop 2's `tools/legacy_import/README.md`,
"Portal 2 phase 5c: go-live, everything in order". In short: both repositories committed and the offline checks green
(here also `PGLITE_DIR=<folder> node tools/e2e-p5c-pglite.mjs`); a backup from today; database change M5c
(`20261027000100_office_lists`); the `subform` function (`npx supabase functions deploy subform --use-api
--no-verify-jwt`: the public form's only door, no sign-in); DCR Desktop 2 2.20.0 the same day, after the push (2.19 keeps
working on M5c; 2.20 needs it); a fresh read and rehearsal, the sales pictures, then the five office-list imports; then
`TZ=UTC node --test` and `node --test` green and this repository's `main` pushed; then the smoke test on A000T2 (a test
invoice from a phone that is not signed in, the e-mailed notice, accepted - a bill waiting for approval - and deleted).
`submit.html` is public: its link can go to subcontractors only after that smoke test.

**Part 3 (switches, New Project, picture, expenses, Takeoffs link) go-live, in order, each live step after the owner's
OK.** A backup from today → database change `20261028000100_estimator` (DCR Desktop 2: `npx supabase db push`) → DCR
Desktop 2 2.21 on the admin PC the same day (its Users page sets the switches too) → push this repository's `main`
(the tests run first) → the owner ticks Estimator (and, later, OneDrive upload) for the people he chooses on admin.html
→ Access → smoke test on **A000T2** only: a picture, a test cost and its receipt corrected to zero. New Project is
checked in the demo (`node tools/devserve.mjs`, `tests/p7w-demo.test.mjs`) and by the PGlite schema check, never on the live
site: a project made there uses up the next real project number (and, once the OneDrive part is on, makes a
OneDrive folder that deleting the project does not remove) - a live New Project test needs the owner's OK for that
first. The OneDrive part comes later and separately: the Microsoft setup, database change `20261028000200_onedrive`,
the `onedrive` function and its secrets (typed by the owner), its status check, then the Files tab in the release
that sets `LIVE = true` in `js/repo/onedrive.js`; until then New Project's folder step is off and says nothing.

**Part 4 (the Files tab's OneDrive part) go-live, in order, each live step after the owner's OK.** The Microsoft side and
the broker are DCR Desktop 2's `docs/ONEDRIVE.md` (the owner's click-by-click setup) and its `tools/legacy_import/README.md`
("OneDrive broker: go-live"). This repository's part:

1. Before (any time): this site may be published with `LIVE = false` - nothing changes for anybody but an admin on
   A000T2, whose OneDrive part answers "not set up yet" until step 3.
2. The Microsoft setup (M0-M6), then a backup, migration `20261028000200_onedrive`, `npx supabase functions deploy
   onedrive`, the settings typed in by the owner (DCR Desktop 2 `tools/onedrive/set_secrets.mjs`), the read-only probe.
3. The admin's **OneDrive self-test** on A000T2 in the published site (project → Files → 🧪 OneDrive self-test): eight
   PASS lines (step 3 proves the browser's chunked upload to OneDrive across sites; step 4 Microsoft's stamp of the app).
   Then the owner deletes `Documents\DCR self-test` of A000T2 in OneDrive and its two rows in DCR Desktop 2.
4. The release that turns it on: `export const LIVE = true;` in `site/js/repo/onedrive.js` (and the assertions that said
   it is off: `p7-onedrive-repo`, `p7-onedrive-pages`, `core-devserve`, `p7w-repo`, `p7w-demo`), `TZ=UTC node --test`
   and `schema-check` green, push `main`. **Done 2026-10-25.**
5. The owner ticks "Can upload to OneDrive" for the people who add documents and floor plans from the web (DCR Desktop 2
   → Users, or the Access tab).

**The photo files (P5b) go-live** is DCR Desktop 2's `docs/PHOTO-FILES.md` §14 (the order of every step, each after the
owner's OK). This repository's part, its step 7: this repository is public and pushing `main` publishes every commit on
the way, so `photo/p5b` goes out as ONE squashed commit on its base, never its own commits:

1. A branch from `origin/main` (the base `photo/p5b` was made from), `git merge --squash photo/p5b`, committed with the
   usual identity (`git -c user.name=... -c user.email=... commit`).
2. `node tools/publish-check.mjs <that branch>` answers "clean" (exit 0): it reads every commit to be pushed - here the
   one - for a numbered street address (FOUND, exit 1: nothing is pushed). Then the two `git log -S` checks of §14
   step 7, typed in the terminal (never written into a file here).
3. `TZ=UTC node --test` and `node --test` green on that branch, then push it as `main`.

**Owner, once (any time before the first publish)**

1. GitHub, account settings → Pages → Verified domains: add and verify `dcrframing.com` (a TXT
   record at the DNS provider). This stops anyone else's Pages site from claiming the address.
2. Repository `dcr-portal2` → Settings → Pages → Build and deployment → Source: **GitHub Actions**.
3. Same page → Custom domain: `portal.dcrframing.com` → Save.
4. DNS provider of `dcrframing.com`: a **CNAME** record `portal` → `barajas545.github.io`.
5. Supabase dashboard, Authentication → URL configuration: Site URL `https://portal.dcrframing.com`;
   Redirect URLs `https://portal.dcrframing.com/index.html` and
   `https://portal.dcrframing.com/change-password.html` (the same values are in DCR Desktop 2's
   `supabase/config.toml`). Authentication → Sign In / Providers: new sign-ups **off**, anonymous
   sign-ins **off**, password at least 10 characters with letters and digits.
6. Supabase dashboard, Realtime → Settings: "Allow public access" **off**.
7. Supabase dashboard, Storage → Settings: upload limit 500 MB (then the main session mirrors it in
   `supabase/config.toml`).

**Go-live day, in order**

1. Check that last night's backup exists (Supabase → Database → Backups).
2. Database change M1 (`npx supabase db push` from DCR Desktop 2), after the owner's OK.
3. `npx supabase functions deploy admin-users` (from DCR Desktop 2), after the owner's OK.
4. Install DCR Desktop 2 2.14.0 on every office PC.
5. **Gate — the managers who see prices today (Q1).** M1 changes nobody's switches, and every manager
   made before it got prices by default, so each of them would see the labor rate in Portal 2 from the
   first sign-in. List them (read-only, owner's OK for the linked query; DCR Desktop 2 `docs/DATABASE.md`
   §19): `select full_name, email from public.profiles where role = 'manager' and can_see_prices and active;`
   The owner answers **per name, in chat**: keep, or turn off (DCR Desktop 2 → Admin → Users → Edit →
   "Sees prices"). Step 6 waits for that answer.
6. Push this repository's `main` branch, after the owner's OK: the workflow runs the tests and
   publishes `site/`.
7. When GitHub shows the certificate is ready: Settings → Pages → tick **Enforce HTTPS**.
8. Try it on the test project A000T2 only (A267, the old portal's sandbox, is not in this database): sign in, Board, a photo from Site Photos, the journal,
   a second browser for "changed by someone else", Desktop 2 showing the photo under "Stored in DCR"
   and both apps in presence.
9. In DCR Desktop 2, Users: give each person who will use Portal 2 an account with a temporary
   password. Tell the crews the address and to add it to the Home Screen.
