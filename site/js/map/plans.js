/* The plan buttons and the Floor Plans card (owner decisions 2026-10-26). The owner's .takeoff files live in his
   OneDrive folder "Projects-Takeoff-Files" (a folder per project, its name starting with the project's number), and
   takeoff-web opens them from each person's own Plans Archive on their computer (or the plans kept on that device):
   the bytes never pass through the portal or the broker. The broker only COUNTS them (op plans_for, read only:
   js/repo/onedrive.js plansFor) - no file or folder name, no item id, no link comes back.

   (1) a project whose takeoff folder(s) hold at least one .takeoff file shows 📐 in Search and on its page, opening
       takeoff-web at its number (#plans=<number>) in a new tab;
   (2) EVERYONE who can see the project sees the button;
   (4) the home page's Floor Plans card (takeoff-web's #plans) for everyone signed in (IM step 5, the owner's D1 of
       2026-12-19).

   * plansLink(number)            takeoff-web at a project's plans ("#plans=A749"), or the archive itself ("#plans");
   * PLANS_HOME                   takeoff-web's plans: the Floor Plans card;
   * planEntry(v)                 one project of a plans_for answer as the pages use it ({number, plans}), or null;
   * planLabel / planTitle        the button's accessible name and its tooltip (the count);
   * planButtonHtml(entry, style) the button ("icon": Search's square beside the result; "button": the project
                                  header's), or "" for a project without a takeoff file (plans 0) or without a number;
   * plansCardFor(me)             whether the home page shows the Floor Plans card.

   On a phone or a tablet (owner decision Q4, 2026-11-04) the takeoff app opens INSIDE the portal - the portal's own copy
   of takeoff-web (site/takeoff/, tools/vendor-takeoff.mjs) in a full-screen frame (js/plan-frame.js), in the
   home-screen app and in Safari alike; a computer keeps the new tab (and its Plans Archive folder, saved in place
   through OneDrive sync). And no door of a phone or a tablet leads to the Plans Archive any more (a folder only Chrome
   or Edge on a computer can open: a dead end there): the 📐 button, the Floor Plans card and the Takeoffs tab's link
   open the 📐 menu or the Plans Library instead.
   * PLAN_FRAME                   the frame's switch (on): off, a phone or a tablet opens the tab as a computer does;
   * handheld(win)                a phone or a tablet (an iPad that calls itself a Mac included), as takeoff-web's own
                                  isPhoneOrTablet says it (js/core/plans-link.js): both apps call the same device one;
   * planRoute(win)               "frame" or "tab": where this device opens the takeoff app;
   * frameLink(nonce)             the portal's copy at #portal=<the hand-over's word>;
   * floorPlansCard(me, handheld) the Floor Plans card's address and words for this device.

   And the save back (owner decisions Q1-Q3, 2026-11-04; contract C3 "Save-back"): a Save in the frame's takeoff app
   hands the saved plan to the portal, which keeps it on the device first and then sends it to OneDrive in place of the
   plan (js/plan-library.js keepSave / sendSaved; the broker's plan_save_session / plan_save_done):
   * PLAN_SAVE_BACK               the save back's switch (on): off, the frame never offers it (canSave is not sent) and
                                  nothing kept on a device is sent;
   * canSaveBack(me)              a person who may save a plan back: one who holds "Can upload to OneDrive" (Q2,
                                  2026-11-04), prices or not (the owner, 2026-12-14 and D5 of 2026-12-19) - the broker
                                  asks the switch (403 forbidden otherwise);
   * saveBackFor(me, on)          the switch and the person together: whether the frame offers a save of the plan;
   * deviceWord(win)              "iPad", "iPhone" or "device": what the words call this device ("Saved on this iPad");
   * whoWord(id)                  the opaque per-person word the frame's app keys its drafts by (ptt-open's `who`);
   * planWord(number, folder, name)  the opaque per-plan word it keys them by too (ptt-open's `plan`, contract addendum
                                  4 E4: one plan copied into two lots' folders never shares a draft).

   And plans for everyone (IM step 5, the owner's decisions D1-D8 of 2026-12-19 - they replace the "no prices" mode of
   2026-12-07 / 2026-12-14, which was never published): Professional Takeoff Tools has no price limits. Every person
   signed in - an admin, a manager, a lead, an accountant, a field person and a view-only person - but never the agents
   account and never a person turned off, gets the 📐 menu, the Plans Library and the Floor Plans card on every device,
   and the takeoff app shows the prices to all of them (the hand-over is exactly what the vendored copy understands:
   no prices field, no keep-only). Names are shown as typed. Saving back to OneDrive stays the upload switch's, on the
   projects the broker's ONEDRIVE_PLAN_SAVE lets in (canSaveBack: a view-only person never holds the switch); anyone
   else's Save in the frame is the takeoff app's own (its share sheet or a download: no canSave). The purge of a
   device's plan copies no longer follows prices: only a person who may no longer open plans at all (turned off, the
   agents account) loses them (planFilesFor false; js/plan-library.js maybeCheck).
   * planFilesFor(me)             the 📐 menu, the Plans Library and the card: every active person but the agents account;
   * PLANS_CLOSED                 what a page says to anyone else (a missing, turned-off or agents profile).

   Pure module (node tests import it). */

export const TAKEOFF_WEB = "https://barajas545.github.io/takeoff-web/index.html";
export const PLANS_HOME = TAKEOFF_WEB + "#plans";
/** The takeoff app's site: the Plans Library hands it a plan window to window (js/plan-handoff.js), to this address only. */
export const TAKEOFF_ORIGIN = new URL(TAKEOFF_WEB).origin;
const NONCE = /^[A-Za-z0-9_-]{16,64}$/;
/** The takeoff app inside the portal on a phone or a tablet (owner decision Q4, 2026-11-04). Off: back to the new tab
    everywhere (and the iPhone or iPad home-screen app told to use Safari) - nothing else changes. */
export const PLAN_FRAME = true;
/** The portal's own copy of the takeoff app, beside every page of the site (they all sit at its root, as the manifest's
    start page does). */
export const TAKEOFF_FRAME = "takeoff/index.html";

/** The takeoff app in a new tab, waiting for the plan this page hands it (takeoff-web js/core/portal-handoff.js). */
export function handoffLink(nonce) {
  if (!NONCE.test(String(nonce || ""))) throw new Error("not a hand-over word");
  return TAKEOFF_WEB + "#portal=" + nonce;
}

/** The portal's copy of the takeoff app in the frame, waiting for the plan this page hands it. */
export function frameLink(nonce) {
  if (!NONCE.test(String(nonce || ""))) throw new Error("not a hand-over word");
  return TAKEOFF_FRAME + "#portal=" + nonce;
}

function coarsePointer(win) {
  try { return !!(win && typeof win.matchMedia === "function" && win.matchMedia("(pointer: coarse)").matches); } catch (e) { return false; }
}

/**
 * A phone or a tablet rather than a computer - takeoff-web's own rule (js/core/plans-link.js isPhoneOrTablet), so the
 * portal and the app never disagree about a device:
 *   · userAgentData.mobile when it says so (Chrome and Edge on a phone; false on an Android tablet is not the last word);
 *   · the user agent's own words for a phone or a tablet (Safari and Firefox have no userAgentData);
 *   · iPadOS asks for the desktop site and calls itself a Mac - a "Mac" with touch points is an iPad (a Mac has none);
 *   · Windows and ChromeOS are computers, touch screen or not (a folded touch laptop still has Edge);
 *   · anything else (an Android tablet asking for the desktop site says "X11; Linux"): touch with a coarse pointer.
 */
export function handheld(win) {
  const nav = (win && win.navigator) || {};
  const ua = String(nav.userAgent || "");
  const uad = nav.userAgentData;
  if (uad && uad.mobile === true) return true;
  if (/Android|iPhone|iPad|iPod|Mobile|Silk|Kindle|BlackBerry|Opera Mini|IEMobile/i.test(ua)) return true;
  const touch = Number(nav.maxTouchPoints) > 0;
  if (touch && /Macintosh/.test(ua)) return true;
  if (/Windows NT|CrOS/.test(ua)) return false;
  return touch && coarsePointer(win);
}

/** Where this device opens the takeoff app: "frame" (a phone or a tablet, the frame switched on) or "tab". `on`
    stands in for PLAN_FRAME (a test). */
export function planRoute(win, on) {
  return (on === undefined ? PLAN_FRAME : !!on) && handheld(win) ? "frame" : "tab";
}

/** Every active person but the agents account (the database's app.is_active(): active, and not the agents role). */
function anyone(me) {
  return !!me && me.active !== false && me.role !== "agents";
}

/** The Plans Library (save plan files on this device), the 📐 menu of files and the Floor Plans card: everyone signed
    in - every active person but the agents account, on every device, prices or not (the owner's D1 of 2026-12-19: no
    price limits in Professional Takeoff Tools; a view-only person opens and looks, never saves back - canSaveBack).
    The broker's plans_list / plan_link answer the same people (the agents account and a turned-off person: 403). */
export function planFilesFor(me) {
  return anyone(me);
}

/** A project number as the broker answers one (A568, A524-B, A000T1): short text without control characters. */
const NUMBER = /^[^\u0000-\u001f\u007f]{1,40}$/;

function esc(v) {
  return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

/** takeoff-web's Plans Archive at this project's plans ("#plans=A749"), or the archive itself without a number. */
export function plansLink(number) {
  const n = String(number == null ? "" : number).trim();
  return TAKEOFF_WEB + (n ? "#plans=" + encodeURIComponent(n) : "#plans");
}

/** {number, plans} from one project of the broker's answer; anything else (a malformed answer) is null. */
export function planEntry(v) {
  if (!v || typeof v !== "object") return null;
  const number = typeof v.number === "string" ? v.number.trim() : "";
  if (!NUMBER.test(number)) return null;
  if (typeof v.plans !== "number" || !Number.isSafeInteger(v.plans) || v.plans < 0) return null;
  return { number, plans: v.plans };
}

export function planLabel(number) {
  return "Plans for " + number + " — open in the takeoff app";
}

export function planTitle(number, plans) {
  return plans + " takeoff file" + (plans === 1 ? "" : "s") + " for " + number +
    " — opens its plans in the takeoff app (your Plans Archive, or the plans kept on this device)";
}

/** The 📐 button of a project with at least one takeoff file, or "" (no button). `menu`: the person gets plan files
    (planFilesFor: everyone signed in), so the button opens the menu of the project's plan files
    (js/pages/plan-buttons.js) - the link stays for a middle click and for a page whose script has not run. `hand` (a
    phone or a tablet): the Plans Archive is no door there, so the button of a profile that gets no plan files (missing,
    turned off, the agents account) says why instead (data-plan-none: PLANS_CLOSED), and the link of one who does is the
    Plans Library (the menu opens over it).
    planButtonHtml(entry, style, me, win) - a profile in place of `menu` - decides both from the person and the window:
    menu = planFilesFor(me), hand = handheld(win). */
export function planButtonHtml(entry, style, menu, hand) {
  if (menu !== null && typeof menu === "object") {
    const win = hand === undefined ? null : hand;
    return planButtonHtml(entry, style, planFilesFor(menu), handheld(win));
  }
  const e = planEntry(entry);
  if (!e || e.plans < 1) return "";
  const href = hand ? "plans-library.html" : plansLink(e.number);
  const attrs = ' href="' + esc(href) + '"' + (hand ? "" : ' target="_blank" rel="noopener"') + ' aria-label="' +
    esc(menu ? "Plans for " + e.number + " — open or save the plan files" : hand ? "Plans for " + e.number : planLabel(e.number)) +
    '" title="' + esc(menu ? e.plans + " takeoff file" + (e.plans === 1 ? "" : "s") + " for " + e.number +
      " — open one, or save it on this device" : hand ? e.plans + " takeoff file" + (e.plans === 1 ? "" : "s") + " for " + e.number
      : planTitle(e.number, e.plans)) + '"' +
    (menu ? ' data-plan-menu="' + esc(e.number) + '" aria-haspopup="dialog"' : hand ? ' data-plan-none="' + esc(e.number) + '" aria-haspopup="dialog"' : "");
  const arrow = hand ? "" : " ↗";
  if (style === "button") return '<a class="pj-btn"' + attrs + '><span aria-hidden="true">📐 Plans' + arrow + "</span></a>";
  return '<a class="se-plan-go"' + attrs + '><span class="ic" aria-hidden="true">📐</span><span class="tx" aria-hidden="true">Plans</span></a>';
}

/** What the 📐 menu and the Plans Library page say to a profile planFilesFor leaves out (missing, turned off, the agents
    account) - never to a person signed in and active. */
export const PLANS_CLOSED = "Plans are not open to this account.";

/** The home page's Floor Plans card (decision 4): everyone signed in, as planFilesFor (the owner's D1 of 2026-12-19) - on
    a computer it opens takeoff-web's plans, on a phone or a tablet the Plans Library (floorPlansCard). */
export function plansCardFor(me) {
  return planFilesFor(me);
}

/** The save back (contract C3, P4): on in the code. The go-live order keeps the owner's WRITE grant on the takeoff
    folder first - until then the broker answers 503 onedrive_not_authorized, and a save simply waits on the device
    (it opens from there, and is sent once OneDrive lets it in). Off: the frame never offers a save (no canSave in
    ptt-open, so the takeoff app keeps its own Save a copy to Files), and nothing kept on a device is sent. */
export const PLAN_SAVE_BACK = true;

/** "Can upload to OneDrive" as the database has it (app.can_upload_onedrive(): DCR Desktop 2
    20261028000100_estimator.sql :113-118, profiles_onedrive_roles :87-88): an admin always, a manager, a lead, an
    accountant or a field person with the switch - never a view-only person (the database never lets one hold it; sb.js
    sets the flag from the row without a role check, so the role is asked here). A copy of pages/shell.js RULES
    .onedrive_upload (this module stays pure: tests/p11-plans-all.test.mjs holds the two equal). */
function uploadSwitch(me) {
  return !!me && (me.role === "admin" || (!!me.can_upload_onedrive && ["manager", "lead", "accountant", "field"].indexOf(me.role) !== -1));
}

/** A person who may save a plan back to OneDrive: one who holds "Can upload to OneDrive" (uploadSwitch; the owner's Q2
    of 2026-11-04), prices or not (the owner, 2026-12-14: "anyone whose Can upload to OneDrive switch is on saves the
    office copy"; kept by his D5 of 2026-12-19) - an admin always; a manager, a lead, an accountant or a field person
    when an admin turned it on; never a view-only person, the agents account or a person turned off. The broker's
    plan_save_session asks the switch (app.can_upload_onedrive()) and its ONEDRIVE_PLAN_SAVE the project - this only
    decides what is offered. */
export function canSaveBack(me) {
  return anyone(me) && uploadSwitch(me);
}

/** The frame offers a save of the plan it opens: the switch (`on` stands in for PLAN_SAVE_BACK: a test) and the
    person. */
export function saveBackFor(me, on) {
  return (on === undefined ? PLAN_SAVE_BACK : !!on) && canSaveBack(me);
}

/** The opaque word for a person the frame's takeoff app keys its drafts by (contract C2b, review PRICE-4: on a shared
    tablet one person is never offered another's unsaved work): base64url of the first 9 bytes of
    sha256("dcr2-who:" + the person's id) - 12 characters, never the id or the e-mail (both repos are public). */
export const WHO_RE = /^[A-Za-z0-9_-]{12}$/;
/** whoWord(id) -> Promise of that word, or "" (no id, or no crypto here). `subtle`: crypto.subtle (a test's). */
export async function whoWord(id, subtle) {
  const s = subtle || (typeof crypto !== "undefined" && crypto && crypto.subtle) || null;
  if (!id || !s || typeof s.digest !== "function") return "";
  try {
    const d = new Uint8Array(await s.digest("SHA-256", new TextEncoder().encode("dcr2-who:" + String(id))));
    let bin = "";
    for (let i = 0; i < 9; i++) bin += String.fromCharCode(d[i]);
    const w = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return WHO_RE.test(w) ? w : "";
  } catch (e) { return ""; }
}

/** The opaque word for a plan the frame's takeoff app keys its drafts by, beside the person's (contract addendum 4 E4:
    the house model copied into two lots' folders - the same name, the same bytes - is two plans, and one lot's unsaved
    work is never offered, dropped or overwritten on the other's): base64url of the first 9 bytes of
    sha256("dcr2-plan:" + NFC(lower(number + "/" + folder + "/" + name))) - 12 characters, the same for every version of
    the plan (never its item id, version or size), never its number, folder or name in the clear (both repos are
    public). `number`: the project's DCR number; `folder`: the plan's folder as plans_list words it; `name`: its file
    name. */
export const PLAN_RE = /^[A-Za-z0-9_-]{12}$/;
/** planWord(number, folder, name) -> Promise of that word, or "" (no number or name, or no crypto here). `subtle`:
    crypto.subtle (a test's). */
export async function planWord(number, folder, name, subtle) {
  const s = subtle || (typeof crypto !== "undefined" && crypto && crypto.subtle) || null;
  const n = String(number == null ? "" : number);
  const f = String(folder == null ? "" : folder);
  const p = String(name == null ? "" : name);
  if (!n.trim() || !p || !s || typeof s.digest !== "function") return "";
  try {
    const text = "dcr2-plan:" + (n + "/" + f + "/" + p).toLowerCase().normalize("NFC");
    const d = new Uint8Array(await s.digest("SHA-256", new TextEncoder().encode(text)));
    let bin = "";
    for (let i = 0; i < 9; i++) bin += String.fromCharCode(d[i]);
    const w = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return PLAN_RE.test(w) ? w : "";
  } catch (e) { return ""; }
}

/** What the words call this device: "iPad" (an iPad, also one that calls itself a Mac with touch), "iPhone", else
    "device" ("Saved on this iPad" / "Saved on this device"). */
export function deviceWord(win) {
  const nav = (win && win.navigator) || {};
  const ua = String(nav.userAgent || "");
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && Number(nav.maxTouchPoints) > 1)) return "iPad";
  if (/iPhone|iPod/.test(ua)) return "iPhone";
  return "device";
}

/** The Floor Plans card for this device: a computer's opens takeoff-web's plans in a new tab (the Plans Archive and
    the plans kept on that computer); a phone's or a tablet's the Plans Library (plans open inside the portal there).
    -> {href, ext, ds}. */
export function floorPlansCard(hand) {
  return hand
    ? { href: "plans-library.html", ext: false, ds: "Open plans on this device: the Plans Library, or 📐 on a project." }
    : { href: PLANS_HOME, ext: true, ds: "Open plans in the takeoff app — the Plans Archive and the plans kept on this device." };
}
