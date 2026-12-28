/* Photo, video, voice note and site note (DCR Desktop 2 docs/PORTAL-PARITY.md §3.4; once a part of the Files tab): the
   bar on the Files tab as ever, and the same four behind "+" on every tab, so nobody looks for Files to take a picture.

   Everyone who may add files has it (view-only accounts do not). Everything goes through the upload queue (custody on
   this device first): photos and videos into photos/<the day>, voice and text notes into documents/Site Notes, each
   under its own name ("IMG 2026-10-19 14.30.12-2.jpg"). They keep this cloud capture (D9): OneDrive takes documents and
   floor plans only.

   * barHtml(ctx): the bar's HTML on the Files tab ("" without the right); its buttons are heard by the page (wire).
   * wire(ctx, {landed}): once per page: the two file inputs and the two dialogs, outside every tab; landed() after a
     file of this project is up.
   * choices(ctx): the same four for the "+" menu; takePhoto(): the header's "Add photo".
   * What happens to the files is said in the bar while it is on the screen, else in the message at the foot.
   * A note being typed and a recording are layers of the page (pages/layers.js): the phone's Back asks before it throws
     them away, and never leaves the page over them. */

import { stamp } from "../map/pacific.js";
import * as uploads from "./uploads.js";
import { layers } from "./layers.js";

const st = { ctx: null, landed: null, following: false, progress: [], up: 0, failed: 0, rec: null, layer: null };
const $ = function (id) { return document.getElementById(id); };

const INPUTS = '<input type="file" id="capPhotoIn" accept="image/*" capture="environment" multiple hidden>' +
  '<input type="file" id="capVideoIn" accept="video/*" capture="environment" hidden>';

const DIALOGS =
  // voice note: record, live transcript where available, review, save to Site Notes
  '<div class="pj-overlay" id="recModal" role="dialog" aria-modal="true" aria-labelledby="recH"><div class="pj-modal" style="max-width:460px">' +
    '<h3 id="recH">🎙 Voice note</h3><div style="text-align:center;margin:6px 0 12px">' +
      '<div id="recTimer" style="font-size:30px;font-weight:700;color:var(--text)">0:00</div>' +
      '<div class="pj-sub" id="recState">Ready to record</div></div>' +
    '<textarea id="recTranscript" class="pj-ta" rows="5" readonly aria-label="Transcript" placeholder="The transcript appears here while you talk."></textarea>' +
    '<div class="pj-sub" id="recHint" style="margin-top:5px"></div>' +
    '<label class="pj-check"><input type="checkbox" id="recSaveTx" checked> Save the transcript as a text file too</label>' +
    '<div class="pj-msg err" id="recMsg" role="alert"></div><div class="pj-modal-actions">' +
      '<button class="pj-btn" id="recCancel" type="button">Cancel</button>' +
      '<button class="pj-btn pj-btn-primary" id="recBtn" type="button">● Start recording</button></div></div></div>' +
  // text note: saved as a .txt into Documents / Site Notes
  '<div class="pj-overlay" id="noteModal" role="dialog" aria-modal="true" aria-labelledby="noteH"><div class="pj-modal">' +
    '<h3 id="noteH">📝 Site note</h3><div class="pj-f"><label for="noteTitle">Title (optional)</label><input id="noteTitle" /></div>' +
    '<div class="pj-f" style="margin-top:8px"><label for="noteBody">Note</label><textarea id="noteBody" rows="7"></textarea></div>' +
    '<div class="pj-msg err" id="noteMsg" role="alert"></div><div class="pj-modal-actions">' +
      '<button class="pj-btn" id="noteCancel" type="button">Cancel</button>' +
      '<button class="pj-btn pj-btn-primary" id="noteSave" type="button">⬆ Save to Site Notes</button></div></div></div>';

export function barHtml(ctx) {
  if (!ctx.canFiles) return "";
  return '<div class="cap-bar"><span class="cap-title">📸 Site documentation</span>' +
    '<button class="pj-btn pj-btn-sm" type="button" id="capPhoto" data-cap="photo">📷 Photo</button>' +
    '<button class="pj-btn pj-btn-sm" type="button" id="capVideo" data-cap="video">🎬 Video</button>' +
    '<button class="pj-btn pj-btn-sm" type="button" id="capVoice" data-cap="voice">🎙 Voice note</button>' +
    '<button class="pj-btn pj-btn-sm" type="button" id="capNote" data-cap="note">📝 Note</button>' +
    '<span class="cap-prog" id="capProg" role="status"></span></div>';
}

const DO = { photo: takePhoto, video: takeVideo, voice: openVoice, note: openNote };
export function choices(ctx) {
  return !ctx.canFiles ? [] : [{ label: "📷 Photo", run: takePhoto }, { label: "🎬 Video", run: takeVideo },
    { label: "🎙 Voice note", run: openVoice }, { label: "📝 Site note", note: "a text file in Files", run: openNote }];
}

export function wire(ctx, hooks) {
  if (st.ctx || !ctx.canFiles) return;
  st.ctx = ctx;
  st.landed = hooks && hooks.landed;
  const box = document.createElement("div");
  box.id = "capParts";
  box.innerHTML = INPUTS + DIALOGS;
  document.body.appendChild(box);
  document.addEventListener("click", function (e) {
    const b = e.target && e.target.closest ? e.target.closest("[data-cap]") : null;
    if (b) DO[b.getAttribute("data-cap")]();
  });
  $("capPhotoIn").addEventListener("change", function () { addFiles(this.files, "photo"); });
  $("capVideoIn").addEventListener("change", function () { addFiles(this.files, "video"); });
  $("noteCancel").addEventListener("click", function () { shut(); });
  $("noteSave").addEventListener("click", keepNote);
  $("recBtn").addEventListener("click", recToggle);
  $("recCancel").addEventListener("click", function () { shut(); });
  ["recModal", "noteModal"].forEach(function (id) {
    $(id).addEventListener("keydown", async function (e) {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      if (await mayLeave()) shut();
    });
  });
}

/* ── what happens to the files ─────────────────────────────────────── */
/** The bar's own line while the bar is on the screen. */
function line() { const p = $("capProg"); return p && p.offsetParent !== null ? p : null; }
function say(text) { const p = line(); if (p) p.textContent = text; else st.ctx.toast(text, "ok"); }

/** The queue, from the first picture on or from the Files tab's first look. */
export function follow() {
  if (st.following || !st.ctx) { paint(); return; }
  st.following = true;
  uploads.onProgress(function (items, evt) {
    st.progress = items;
    if (evt && evt.type === "done" && evt.item && String(evt.item.projectId) === String(st.ctx.pid)) {
      st.up += 1;
      if (st.landed) st.landed();
    }
    paint();
  });
}

function paint() {
  if (!st.ctx) return;
  const s = uploads.summaryOf(st.progress, st.ctx.pid);
  const files = function (n) { return n + " file" + (n === 1 ? "" : "s"); };
  if (!line()) {
    // another tab is open: only what somebody waits for, or has to do something about
    if (s.failed > st.failed) st.ctx.toast(files(s.failed) + " could not upload.", { kind: "error", ms: 8000, action: { label: "Retry", run: function () { uploads.retryAll(); } } });
    else if (!s.total && st.up) { st.ctx.toast("✓ " + files(st.up) + " saved with this project.", "ok"); st.up = 0; }
  }
  st.failed = s.failed;
  const p = $("capProg");
  if (!p) return;
  if (!s.total) { if (st.up) { p.textContent = "✓ " + st.up + " saved"; st.up = 0; } return; }
  const pending = s.total - s.failed;
  p.textContent = (pending ? (navigator.onLine === false ? "No signal — " + files(pending) + " kept on this device" : "Uploading " + files(pending) + "…") : "") +
    (s.failed ? (pending ? " · " : "") + s.failed + " could not upload " : "");
  if (s.failed) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "pj-btn pj-btn-sm"; b.textContent = "↻ Retry";
    b.addEventListener("click", function () { uploads.retryAll(); });
    p.appendChild(b);
  }
}

/* ── photo, video ──────────────────────────────────────────────────── */
export function takePhoto() { const i = $("capPhotoIn"); if (i) { i.value = ""; i.click(); } }
export function takeVideo() { const i = $("capVideoIn"); if (i) { i.value = ""; i.click(); } }

async function addFiles(files, kind) {
  const ctx = st.ctx;
  const arr = Array.prototype.slice.call(files || []).filter(function (f) { return f && f.size; });
  if (!arr.length) return;
  follow();
  let ok = 0;
  for (let i = 0; i < arr.length; i++) {
    const f = arr[i];
    const k = kind || (uploads.isVideoFile(f) ? "video" : "photo");
    try {
      await uploads.enqueue({ projectId: ctx.pid, file: f, kind: k, takenAt: new Date() });
      ok++;
    } catch (e) { ctx.toast(ctx.errorText(e), "error"); }
  }
  if (ok) say(ok + " file" + (ok === 1 ? "" : "s") + " saved on this device — uploading…");
}

/* ── the two dialogs ───────────────────────────────────────────────── */
/** May Back or Esc throw away what is in the open dialog? */
function mayLeave() {
  const r = st.rec;
  if (r) return r.phase === "idle" ? true : st.ctx.confirm("The recording is thrown away.", { title: "Leave the voice note?", okText: "Throw it away", danger: true });
  if (!$("noteTitle").value.trim() && !$("noteBody").value.trim()) return true;
  return st.ctx.confirm("What you typed is thrown away.", { title: "Leave the site note?", okText: "Throw it away", danger: true });
}
function over(id, first) {
  $(id).classList.add("open");
  st.layer = layers.open({ name: id === "recModal" ? "voice note" : "site note", mayClose: mayLeave, close: function () { st.layer = null; recDrop(); $(id).classList.remove("open"); } });
  const f = $(first);
  if (f) f.focus();
}
function shut() { if (st.layer) st.layer.done(); }

export function openNote() {
  $("noteTitle").value = "";
  $("noteBody").value = "";
  $("noteMsg").textContent = "";
  over("noteModal", "noteBody");
}
async function keepNote() {
  const body = $("noteBody").value.trim(), title = $("noteTitle").value.trim();
  if (!body) { $("noteMsg").textContent = "Write something first."; return; }
  $("noteSave").disabled = true;
  try {
    const when = new Date();
    const file = new File([(title ? title + "\n" : "") + stamp(when).replace(/\./g, ":") + " (Pacific)\n\n" + body], "note.txt", { type: "text/plain" });
    follow();
    await uploads.enqueue({ projectId: st.ctx.pid, file: file, kind: "note", takenAt: when,
      name: title ? uploads.noteName("Note", when, title, ".txt") : undefined });
    shut();
    say("✓ Note saved on this device — uploading to Site Notes");
  } catch (e) { $("noteMsg").textContent = st.ctx.errorText(e); }
  $("noteSave").disabled = false;
}

/* voice notes: Start → live transcript where the browser has one → Stop → review (editable) →
   Save queues the audio, and the reviewed transcript as a .txt beside it, into Site Notes. */
export function openVoice() {
  st.rec = { phase: "idle", tx: "", interim: "", chunks: [], blob: null, mime: "", sr: null, mr: null, stream: null, timer: null, t0: 0 };
  const supported = window.SpeechRecognition || window.webkitSpeechRecognition;
  $("recTranscript").value = ""; $("recTranscript").readOnly = true;
  $("recHint").textContent = supported ? "" :
    "Live transcription isn't available on this device — the audio still saves; you can type the transcript after stopping.";
  $("recTimer").textContent = "0:00";
  $("recState").textContent = "Ready to record";
  $("recMsg").textContent = "";
  $("recBtn").textContent = "● Start recording"; $("recBtn").disabled = false;
  over("recModal", "recBtn");
}

async function recToggle() {
  const r = st.rec;
  if (!r) return;
  if (r.phase === "review") { recSave(); return; }
  if (r.phase === "rec") {
    clearInterval(r.timer);
    if (r.sr) { try { r.sr.onend = null; r.sr.stop(); } catch (e) { /* */ } }
    const full = (r.tx + " " + r.interim).replace(/\s+/g, " ").trim();
    $("recTranscript").value = full;
    $("recTranscript").readOnly = false;
    $("recTranscript").placeholder = "No transcript was captured — you can type one here before saving.";
    $("recState").textContent = "Review — check the transcript, then Save";
    $("recHint").textContent = "The transcript is saved as a .txt next to the audio in Site Notes.";
    $("recBtn").textContent = "⬆ Save";
    r.phase = "review";
    try { r.mr.stop(); } catch (e) { /* */ }
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    r.sr = new SR();
    r.sr.continuous = true; r.sr.interimResults = true; r.sr.lang = navigator.language || "en-US";
    r.sr.onresult = function (ev) {
      let interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        if (ev.results[i].isFinal) r.tx += ev.results[i][0].transcript + " ";
        else interim += ev.results[i][0].transcript;
      }
      r.interim = interim;
      $("recTranscript").value = (r.tx + " " + interim).replace(/\s+/g, " ").trim();
    };
    r.sr.onend = function () { if (r.phase === "rec") { try { r.sr.start(); } catch (e) { /* */ } } };
    try { r.sr.start(); } catch (e) { /* */ }
    await new Promise(function (res) { setTimeout(res, 350); });   // the recognizer first (Android)
  }
  try { r.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) {
    if (r.sr) { try { r.sr.onend = null; r.sr.stop(); } catch (x) { /* */ } }
    $("recMsg").textContent = "Microphone access was denied.";
    return;
  }
  if (st.rec !== r) { r.stream.getTracks().forEach(function (t) { t.stop(); }); return; }      // closed while the question of the microphone was open
  const MR = window.MediaRecorder;
  const mime = MR && MR.isTypeSupported && MR.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus"
    : MR && MR.isTypeSupported && MR.isTypeSupported("audio/mp4") ? "audio/mp4" : "";
  r.mime = mime || "audio/webm";
  r.mr = mime ? new MR(r.stream, { mimeType: mime }) : new MR(r.stream);
  r.mr.ondataavailable = function (e) { if (e.data && e.data.size) r.chunks.push(e.data); };
  r.mr.onstop = function () {
    if (r.stream) r.stream.getTracks().forEach(function (t) { t.stop(); });
    r.blob = new Blob(r.chunks, { type: (r.mr && r.mr.mimeType) || r.mime });
  };
  r.mr.start();
  r.phase = "rec"; r.t0 = Date.now();
  r.timer = setInterval(function () {
    const s = Math.floor((Date.now() - r.t0) / 1000);
    $("recTimer").textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }, 500);
  $("recState").textContent = "Recording…";
  $("recBtn").textContent = "■ Stop";
}

async function recSave() {
  const ctx = st.ctx, r = st.rec;
  for (let w = 0; w < 20 && !r.blob; w++) await new Promise(function (res) { setTimeout(res, 100); });
  if (!r.blob || !r.blob.size) { $("recMsg").textContent = "No audio was captured."; return; }
  const type = r.blob.type || r.mime;
  const ext = type.indexOf("mp4") !== -1 ? ".m4a" : ".webm";
  const when = new Date();
  const name = uploads.noteName("Voice note", when, "", ext);
  $("recBtn").disabled = true;
  $("recState").textContent = "Saving…";
  try {
    follow();
    await uploads.enqueue({ projectId: ctx.pid, file: new File([r.blob], "voice" + ext, { type: type }), kind: "voice", takenAt: when, name: name });
    const txt = $("recTranscript").value.trim();
    if (txt && $("recSaveTx").checked) {
      const base = name.replace(/\.[^.]+$/, "");
      await uploads.enqueue({ projectId: ctx.pid, kind: "note", takenAt: when, name: base + " - transcript.txt",
        file: new File(["Voice note transcript — " + base + "\n\n" + txt], "transcript.txt", { type: "text/plain" }) });
    }
    r.phase = "idle";
    shut();
    say("✓ Voice note saved on this device — uploading to Site Notes");
  } catch (e) {
    $("recMsg").textContent = ctx.errorText(e);
    $("recBtn").disabled = false;
    $("recBtn").textContent = "⬆ Save";
    $("recState").textContent = "Review — check the transcript, then Save";
  }
}

/** The recording's microphone and timers go with its dialog. */
function recDrop() {
  const r = st.rec;
  st.rec = null;
  if (!r) return;
  clearInterval(r.timer);
  if (r.sr) { try { r.sr.onend = null; r.sr.stop(); } catch (e) { /* */ } }
  if (r.mr && r.mr.state === "recording") { r.mr.onstop = null; try { r.mr.stop(); } catch (e) { /* */ } }
  if (r.stream) r.stream.getTracks().forEach(function (t) { t.stop(); });
}
