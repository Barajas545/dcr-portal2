/* The sign-in page (BLUEPRINT 2.2.4): Supabase sign-in with the DCR Desktop 2 account,
   "Keep me signed in on this device", ?next= (only a bare page of this site), the temporary-password
   page, "This account is not active", and network errors that never sign anyone out.
   One attempt per press: Supabase allows 30 sign-ins per 5 minutes per address, and the office PCs
   share the same address. */
import { signIn, session, me, signOut, isNetworkError, forgetSavedPlans, storedUserId, hasStoredSession, cachedMe } from "../sb.js";
import { safeNext, scrubbedSearch, errorText, company, companyInfo, landingFor, markLanded, firstAnswer } from "../common2.js";
import { signInEnded } from "../kept.js";
import "../install.js";

const $ = (id) => document.getElementById(id);

function rawNext() {
  const m = /[?&]next=([^&]+)/.exec(location.search);
  return m ? m[1] : "";
}
// an explicit ?next= wins (a task link, a bill link: safeNext, unchanged); without one, the person's landing (the Books
// program, release B: an accountant with financials -> the Accounting page; everyone else -> Home). Either way this
// session has landed, so Home does not send them on again (common2.js bounceFor).
const asked = rawNext() && safeNext(rawNext(), "-") !== "-" ? safeNext(rawNext()) : "";   // a ?next= safeNext refuses: none
const next = asked || "dashboard.html";
const go = (p) => asked || landingFor(p);
const nextAfterPassword = (p) => {
  markLanded();
  return p && p.must_change_password ? "change-password.html?next=" + encodeURIComponent(go(p)) : go(p);
};

function showError(text) {
  const err = $("err");
  err.textContent = text || "";
  err.classList.toggle("show", !!text);
}

function paintBrand() {
  $("companyName").textContent = company + " Portal";
  if (companyInfo.logo) $("companyLogo").src = companyInfo.logo;
  if (/^my-tasks\.html/.test(next)) {
    $("subtitle").textContent = "Sign in to see your tasks and send an update.";
    $("noAccount").hidden = false;
  }
  if (/[?&]inactive=1/.test(location.search)) showError("This account is not active. Ask the office.");
}

/* Already signed in on this device: straight on (replace, so this page is no back-target).
   Only a real "signed out" answer keeps them here; a connection problem keeps the stored sign-in. On a weak signal the
   next page is opened with the profile this device read last: its own check goes on there (common2.js requireAuth). */
async function alreadyIn() {
  const last = hasStoredSession() ? cachedMe() : null;
  const kept = last && last.active && last.role !== "agents" ? last : null;
  let signedIn = false;
  const first = await firstAnswer((async () => {
    signedIn = !!(await session());
    return signedIn ? me() : null;
  })(), kept, 2500);
  if (first.late) { location.replace(nextAfterPassword(kept)); return; }
  if (first.error) {
    if (signedIn && !isNetworkError(first.error)) showError(errorText(first.error));
    return;
  }
  if (!signedIn) { signInEnded(); return; }          // (kept.js: the words left here wait for the same person, 7 days)
  const p = first.value;
  if (!p || !p.active || p.role === "agents") {
    // the plans a turned-off account saved here go first: the account the profile was read for, never a newer sign-in
    if (p && p.id && p.id === storedUserId()) await forgetSavedPlans(p.id);
    await signOut();
    showError("This account is not active. Ask the office.");
    return;
  }
  location.replace(nextAfterPassword(p));
}

async function submit(e) {
  e.preventDefault();
  const btn = $("submitBtn");
  const email = $("email").value.trim();
  const password = $("password").value;
  if (!email || !password) { showError("Enter your e-mail address and your password."); return; }
  showError("");
  btn.disabled = true;
  btn.textContent = "Signing in…";
  try {
    const p = await signIn(email, password, $("remember").checked);
    location.replace(nextAfterPassword(p));
  } catch (ex) {
    showError(errorText(ex));
    btn.disabled = false;
    btn.textContent = "Sign In";
    $("password").select();
  }
}

/* A sign-in typed before this script took over (an older page, a browser that submitted the form
   itself) must not stay in the address bar or the history: only ?next= and ?inactive= are kept. */
function scrubAddress() {
  const clean = scrubbedSearch(location.search);
  if (clean === location.search) return;
  try { history.replaceState(history.state, "", location.pathname + clean + location.hash); } catch (e) { /* not important */ }
}

function start() {
  scrubAddress();
  paintBrand();
  $("loginForm").addEventListener("submit", submit);
  // the form ships disabled (index.html): only now can Enter or Sign In do anything
  $("loginFields").disabled = false;
  $("authLoading").hidden = true;
  alreadyIn();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
