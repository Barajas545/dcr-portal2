/* The one sheet every form of a project opens in (DCR Desktop 2 docs/PORTAL-PARITY.md §4.0; taken out of the estimate
   editor's est-sheet.js in PP1a): the whole screen on a phone with its main button always in view and above the
   keyboard, a card elsewhere. The phone's Back closes it (pages/layers.js), Esc, × and a tap beside it too, never over
   words that wait: they are asked about.

   * sheetHtml / conflictHtml: its HTML (pure strings; every value escaped).
   * makeFrame(box, hooks): the frame alone, for a page that keeps its own rules (the estimate editor): show, hide,
     error, notice, busy, clash. What is wrong stands in the row of the buttons, in view however long the form is. The
     keyboard is always in the open sheet: while the button it was on rests it waits on ✕, and goes back to it; from the
     page behind (a click on plain words left it there) Tab leads into the sheet and Esc closes it.
   * askSave(message): Desktop 2's question at closing: "save" | "leave" | "stay".
   * openForm(opts): a whole form: Save, "Save and next", "Save changes?", the clash panel, and the answer that never
     came (§6.5): an "add" is never simply sent again - the list is read first and the page says what it found. A save
     that takes its time holds nobody: once the page says so the sheet can be closed, and the answer, when it comes after
     all, touches nothing that was opened since.

   A money form carries data-assist-money (opts.money), which Guided Assist hides whole (§10.2). */

import { D, toast, confirmBox, errorText } from "./shell.js";
import { layers } from "./layers.js";
import { setFoot, keyboardPx, onView } from "./foot.js";
import { SLOW_MS, WEAK, unanswered } from "./patience.js";
import { wayBack } from "./rows.js";

const esc = function (v) {
  return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
};
function attr(k, v) { return v === undefined || v === null || v === false ? "" : " " + k + (v === true ? "" : '="' + esc(v) + '"'); }

/** The clash panel: one line per field both changed; [Keep theirs] [Use mine]. lines: [{label, theirs, mine}]. */
export function conflictHtml(lines, who) {
  const name = who || "Someone else";
  return '<div class="es-clash" id="esClash" role="alert"><p><b>' + esc(name) + " saved this first.</b> Pick what stays:</p><ul>" +
    (lines || []).map(function (l) {
      return "<li>" + esc(name) + " changed " + esc(l.label) + ": theirs <b>" + esc(l.theirs) + "</b> · yours <b>" + esc(l.mine) + "</b></li>";
    }).join("") + '</ul><div class="es-row"><button type="button" class="es-act" data-act="keepTheirs">Keep theirs</button>' +
    '<button type="button" class="es-act es-primary" data-act="useMine">Use mine</button></div></div>';
}

/** Two people changed the same row: every box that really differs with its two buttons, theirs and mine (§6.2). lines:
    [{field, label, theirs, mine}]; others: what else they changed, which stays as they saved it. */
export function choicesHtml(lines, who, others) {
  const name = who || "Someone else", one = (lines || []).length === 1;
  const side = function (l, s, said) {
    return '<button type="button" class="es-pick" data-act="pickSide" data-field="' + esc(l.field) + '" data-side="' + s + '" aria-pressed="false"><small>' +
      (s === "mine" ? "Yours" : esc(name) + "’s") + "</small><span>" + esc(said) + "</span></button>";
  };
  return '<div class="es-clash es-choose" id="esClash" role="alert"><p><b>' + esc(name) + " saved this while you were changing it.</b> Tap what stays:</p>" +
    (lines || []).map(function (l) {
      return '<div class="es-choice" role="group" aria-label="' + esc(l.label) + '"><b>' + esc(l.label) + "</b><div>" + side(l, "theirs", l.theirs) + side(l, "mine", l.mine) + "</div></div>";
    }).join("") + (others && others.length ? "<p>" + esc(name) + " also changed: " + esc(others.join(", ")) + ". That stays as they saved it.</p>" : "") +
    '<div class="es-row"><button type="button" class="es-act" data-act="pickNone">Not now</button>' +
    (one ? "" : '<button type="button" class="es-act es-primary" data-act="pickDone" disabled>Save these</button>') + "</div></div>";
}

/** A sheet: its title, its body, its footer (Save / Save and next / Cancel). */
export function sheetHtml(title, body, opts) {
  const o = opts || {};
  return '<div class="es-sheet-bg" data-act="close"></div><div class="es-sheet-card" role="dialog" aria-modal="true" aria-labelledby="esSheetTitle"' +
    attr("data-assist-money", !!o.money) + '>' +
    '<div class="es-sheet-hd"><h3 id="esSheetTitle">' + esc(title) + '</h3><button type="button" class="es-x" data-act="close" aria-label="Close">✕</button></div>' +
    '<div class="es-notice" id="esSheetNotice" hidden></div><div class="es-sheet-bd">' + body + "</div>" +
    '<div class="es-sheet-ft"><div class="es-err" id="esSheetErr" role="alert"></div>' + (o.danger ? '<button type="button" class="es-act es-danger" data-act="' + esc(o.danger.act) + '"' +
      attr("disabled", !!o.danger.disabled) + attr("title", o.danger.title || null) + ">" + esc(o.danger.text) + "</button>" : "") +
    '<span class="es-sp"></span><button type="button" class="es-act" data-act="close">' + esc(o.cancel || "Cancel") + "</button>" +
    (o.next ? '<button type="button" class="es-act" data-act="saveNext" id="esSaveNext">' + esc(o.next === true ? "Save and next" : o.next) + "</button>" : "") +
    (o.save === false ? "" : '<button type="button" class="es-act es-primary" data-act="save" id="esSave">' + esc(o.save || "Save") + "</button>") + "</div></div>";
}

/** "Save changes?" as Desktop 2 asks it (Save | Don't save | Cancel): "save", "leave" or "stay". */
export async function askSave(message) {
  const modal = D().modal;
  if (typeof modal !== "function") return (await confirmBox("Leave without saving? " + message, { title: "Unsaved changes", okText: "Leave", danger: true })) ? "leave" : "stay";
  const r = await modal({ title: "Save changes?", message: message, okText: "Save", altText: "Don't save", cancelText: "Cancel", fields: [] });
  return r === true ? "save" : r === "alt" ? "leave" : "stay";
}

const FIRST = ".es-sheet-bd input:not([disabled]):not([type=hidden]), .es-sheet-bd textarea:not([disabled]), .es-sheet-bd select:not([disabled])";
const STOPS = "a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex='0']";

/**
 * The frame in one element (class es-sheet, hidden while nothing is open). free(): Cancel can be pressed again while the
 * other buttons still rest (busy); still(on): its boxes rest. hooks: {name, mayClose() -> true | false |
 * a promise of one (asked by the phone's Back), closed() (Back took it off: the owner forgets its form)}.
 */
export function makeFrame(box, hooks) {
  const h = hooks || {};
  let layer = null, opener = null, stopWatch = null, from = null, rested = null;

  function measure() {
    // the Save row of a sheet that fills the screen is the foot the message with Undo stands on; the keyboard of a
    // phone covers the page's lower part, so the sheet ends above it
    const w = typeof window !== "undefined" ? window : null;
    const ft = box.querySelector(".es-sheet-ft");
    const card = box.querySelector(".es-sheet-card");
    if (!w || !ft || !card || typeof ft.getBoundingClientRect !== "function") return;
    const keys = keyboardPx(w);
    if (box.style && box.style.setProperty) box.style.setProperty("--dcr-kb", keys + "px");
    const full = card.getBoundingClientRect().width >= w.innerWidth - 2;
    setFoot("sheet", full ? ft.getBoundingClientRect().height + keys : 0);
  }
  /** Tab stays inside the sheet. */
  function onTab(e) {
    if (e.key !== "Tab" || !isOpen()) return;
    const all = Array.prototype.filter.call(box.querySelectorAll(STOPS), function (n) { return !n.closest("[hidden]") && (n.offsetParent !== null || n.offsetParent === undefined); });
    if (!all.length) return;
    const first = all[0], last = all[all.length - 1], on = document.activeElement;
    if (e.shiftKey && (on === first || !box.contains(on))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (on === last || !box.contains(on))) { e.preventDefault(); first.focus(); }
  }
  box.addEventListener("keydown", onTab);
  /** Nothing has the keyboard: the browser takes it from a button that rests, or was taken away. */
  function nowhere() { const at = document.activeElement; return !at || at === document.body || (box.contains(at) && !!at.disabled); }
  /** … then it waits on ✕. */
  function keyboard() { const x = box.querySelector(".es-x"); if (isOpen() && x && nowhere()) x.focus({ preventScroll: true }); }
  document.addEventListener("keydown", function (e) {
    if (!isOpen() || e.defaultPrevented || (e.key !== "Tab" && e.key !== "Escape") || !nowhere() || document.querySelector(".dcr-mo.open")) return;
    if (e.key === "Tab") { onTab(e); return; }
    const x = box.querySelector(".es-x");
    if (x) { e.preventDefault(); x.click(); }
  });

  function clear() {
    if (stopWatch) { stopWatch(); stopWatch = null; }
    box.hidden = true;
    box.innerHTML = "";
    document.body.classList.remove("es-sheet-open");
    setFoot("sheet", 0);
    const back = opener && opener();                       // (the page may have drawn its button anew meanwhile)
    opener = null;
    if (back && typeof back.focus === "function") { try { back.focus({ preventScroll: true }); } catch (e) { /* */ } }
  }
  function isOpen() { return !box.hidden; }

  return {
    box,
    isOpen,
    /** Shows a sheet (or another one in the open frame: the same step of Back). */
    show: function (title, body, opts) {
      if (!isOpen()) opener = wayBack(document.activeElement);
      box.innerHTML = sheetHtml(title, body, opts);
      box.hidden = false;
      document.body.classList.add("es-sheet-open");
      if (!layer || !layer.isOpen()) {
        layer = layers.open({ name: h.name || "sheet", mayClose: h.mayClose || null, close: function () { clear(); if (h.closed) h.closed(); } });
      }
      if (!stopWatch) stopWatch = onView(measure);
      measure();
      const first = box.querySelector(FIRST);
      setTimeout(function () { try { (first || box.querySelector(".es-x")).focus(); } catch (e) { /* */ } }, 20);
    },
    /** Takes it off the screen, unasked; resolves when its step of Back is gone too. */
    hide: function () {
      const l = layer;
      layer = null;
      if (l && l.isOpen()) return l.done();
      if (isOpen()) clear();
      return Promise.resolve();
    },
    error: function (text) {
      const n = box.querySelector("#esSheetErr");
      if (n) { n.textContent = text || ""; measure(); }
      else if (text) toast(text, "error");
    },
    notice: function (text) {
      const n = box.querySelector("#esSheetNotice");
      if (!n) return;
      n.hidden = !text;
      n.textContent = text || "";
    },
    /** While its words are on their way the boxes rest: nothing is typed that would not be in them. (A question about the
        save, put in meanwhile, does not.) The keyboard waits on ✕ and comes back to its box. */
    still: function (on) {
      const bd = box.querySelector(".es-sheet-bd"), x = box.querySelector(".es-x"), at = document.activeElement;
      if (!bd) return;
      if (on && bd.contains(at)) { from = at; x.focus({ preventScroll: true }); }
      Array.prototype.forEach.call(bd.children, function (n) { if (on) n.setAttribute("inert", ""); else n.removeAttribute("inert"); });
      if (!on && from) { if (at === x && from.isConnected !== false) from.focus({ preventScroll: true }); from = null; }
    },
    /** While a save is on its way its buttons rest; afterwards each is as it was. */
    busy: function (on) {
      const at = document.activeElement, x = box.querySelector(".es-x");
      if (on && at !== x) rested = box.contains(at) && at.closest(".es-sheet-ft, .es-moves") ? at : nowhere() ? box.querySelector("#esSave") : null;
      box.querySelectorAll(".es-sheet-ft button, .es-moves button, .es-clash button").forEach(function (b) {
        if (on) { if (b.dataset.wasDisabled === undefined) b.dataset.wasDisabled = b.disabled ? "1" : ""; b.disabled = true; }
        else if (b.dataset.wasDisabled !== undefined) { b.disabled = b.dataset.wasDisabled === "1"; delete b.dataset.wasDisabled; }
      });
      if (on) { keyboard(); return; }
      if (rested && !rested.disabled && box.contains(rested) && at === x) rested.focus({ preventScroll: true });
      rested = null;
    },
    keyboard: keyboard,
    free: function () { box.querySelectorAll(".es-sheet-ft [data-act=close]").forEach(function (b) { if (b.dataset.wasDisabled === "") b.disabled = false; }); },
    clash: function (lines, who, others) {
      const bd = box.querySelector(".es-sheet-bd");
      if (!bd) return;
      const old = box.querySelector("#esClash");
      if (old) old.remove();
      const holder = document.createElement("div");
      holder.innerHTML = others ? choicesHtml(lines, who, others) : conflictHtml(lines, who);
      bd.insertBefore(holder.childNodes[0], bd.childNodes[0] || null);
      bd.scrollTop = 0;
    },
  };
}

export { unanswered };

let own = null;                       // openForm's frame (one form at a time)
function ownFrame() {
  if (own && own.box.isConnected !== false) return own;
  const box = document.createElement("div");
  box.className = "es-sheet";
  box.id = "pjSheet";
  box.hidden = true;
  document.body.appendChild(box);
  own = makeFrame(box, { name: "sheet", mayClose: function () { return form ? form.mayClose() : true; }, closed: function () { if (form) form.gone(); } });
  box.addEventListener("click", function (e) {
    const t = e.target && e.target.closest ? e.target.closest("[data-act]") : null;
    if (!t || !form || t.disabled) return;
    form.act(t.getAttribute("data-act"), t);
  });
  const typed = function (e) { if (form && e.target && e.target.closest && e.target.closest(".es-sheet-bd")) form.typed(e); };
  box.addEventListener("input", typed);
  box.addEventListener("change", typed);
  box.addEventListener("submit", function (e) { e.preventDefault(); });
  box.addEventListener("keydown", function (e) {
    if (!form) return;
    if (e.key === "Escape") { e.preventDefault(); form.act("close"); return; }
    const mod = e.metaKey || e.ctrlKey;
    if (mod && (e.key === "s" || e.key === "S")) { e.preventDefault(); form.act("save"); return; }
    if (mod && e.key === "Enter") { e.preventDefault(); form.act(form.hasNext ? "saveNext" : "save"); return; }
    if (e.key === "Enter" && e.target && e.target.tagName === "INPUT") { e.preventDefault(); form.act("save"); }
  });
  return own;
}
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("beforeunload", function (e) { if (form && form.dirty() && !form.kept()) { e.preventDefault(); e.returnValue = ""; } });
}

let form = null;

/**
 * A form in the sheet. opts:
 *   title, body (HTML, its values escaped by the caller), save (the button's word), next ("Save and next": true or a
 *   word), cancel, danger, money;
 *   question    asked at closing over unsaved words ("This task has changes that are not saved yet.");
 *   onSave({next}) -> a promise: done (the sheet closes; with next, opts.fresh() gives the empty body and it stays), or
 *               {stay: true} (the page says why itself), or it fails: the error is shown, the words stay. It may be
 *               answered after the sheet was closed (onClosed was called): then it only tells the page;
 *   findMade()  -> for an "add" whose answer never came: the record it made, or null (§6.5);
 *   kept        true (or a function that says so) when what is typed is kept on this device: leaving the page is not
 *               asked about;
 *   onAct(act, button), onTyped(event), onThrown() (the words were thrown away at closing), onClosed().
 * -> {frame, close(force), clash(lines, who) -> "theirs" | "mine", choose(lines, who, others) -> {field: "theirs" |
 *     "mine"} or null (not now), dirty(on), saveOff(on) (nothing can be saved here any more, or again)}
 */
export function openForm(opts) {
  const o = opts || {};
  const frame = ownFrame();
  const st = { dirty: false, busy: false, maybe: false, clash: null, choose: null, picks: {}, off: false };
  const me = {
    hasNext: !!o.next,
    kept: function () { return typeof o.kept === "function" ? !!o.kept() : !!o.kept; },
    dirty: function () { return st.dirty; },
    typed: function (e) { if (!st.dirty) st.dirty = true; if (o.onTyped) o.onTyped(e); },
    mayClose: function () {
      if (st.choose) { st.choose(null); return false; }              // "not now": the form stays, nothing is saved
      if (st.busy) return st.said ? leaveIt() : false;
      return st.dirty ? ask() : true;
    },
    gone: function () { form = null; if (st.clash) st.clash("theirs"); if (st.choose) st.choose(null); if (o.onClosed) o.onClosed(); },
    act: async function (act, button) {
      if (act === "close") { if (await me.mayClose() && form === me) await frame.hide(); return; }
      if (act === "keepTheirs" || act === "useMine") { const c = st.clash; st.clash = null; if (c) c(act === "useMine" ? "mine" : "theirs"); return; }
      if (act === "pickSide" || act === "pickNone" || act === "pickDone") { if (st.choose) pick(act, button); return; }
      if (st.busy) return;
      if (act === "save" || act === "saveNext") { save(act === "saveNext"); return; }
      if (act === "lookAgain") { look(); return; }
      if (o.onAct) o.onAct(act, button);
    },
  };
  form = me;
  const open = function () { return form === me; };

  /** Closed while its save still waits for an answer. */
  function leaveIt() {
    if (!me.kept()) return confirmBox("No answer came yet, so it may be saved or not. What is typed here is not kept.", { title: "Close this form?", okText: "Close" });
    toast("It may still be saved. Your words are kept on this device.", "info");
    return true;
  }
  async function ask() {
    if (st.maybe) return confirmBox(MAYBE + " What is typed here is not kept.", { title: "Close this form?", okText: "Close" });
    const r = await askSave(o.question || "This has changes that are not saved yet.");
    if (r === "save" && form === me) save(false);                // it closes itself once the save went through
    if (r === "leave" && o.onThrown) o.onThrown();
    return r === "leave";
  }
  /** One box's side was tapped: with one box that is the answer, with more "Save these" waits until each has one. */
  function pick(act, button) {
    if (act === "pickNone") { st.choose(null); return; }
    if (act === "pickDone") { st.choose(st.picks); return; }
    const field = button.getAttribute("data-field"), all = frame.box.querySelectorAll('.es-pick[data-side="mine"]').length;
    st.picks[field] = button.getAttribute("data-side");
    if (all === 1) { st.choose(st.picks); return; }
    button.parentNode.querySelectorAll(".es-pick").forEach(function (b) { b.setAttribute("aria-pressed", String(b === button)); });
    const done = frame.box.querySelector("[data-act=pickDone]");
    if (done) done.disabled = Object.keys(st.picks).length < all;
  }
  async function save(next) {
    if (st.busy || st.maybe || st.off) return;
    st.busy = true;
    frame.error("");
    frame.busy(true);
    const slow = setTimeout(function () {
      if (!open() || !st.busy || st.choose || st.clash) return;
      st.said = true;
      frame.notice(WEAK + " You can close this and go on.");
      frame.free();
    }, SLOW_MS);
    try {
      const r = await o.onSave({ next: !!next });
      if (!open() || (r && r.stay)) return;
      await through(next);
    } catch (e) {
      if (!open()) { toast((o.title ? o.title + ": " : "") + (unanswered(e) ? MAYBE : errorText(e)), "error"); return; }
      if (unanswered(e) && typeof o.findMade === "function") { st.maybe = true; st.busy = false; await look(next); return; }
      frame.error(errorText(e));
    } finally {
      clearTimeout(slow);
      st.busy = false;
      if (form === me) frame.busy(false);
      if (form === me && st.said && !st.maybe) frame.notice("");
      st.said = false;
      if (form === me && (st.maybe || st.off)) offSave();
    }
  }
  async function through(next) {
    st.dirty = false;
    st.maybe = false;
    if (next && o.fresh) { frame.show(o.title, o.fresh(), o); return; }
    if (form === me) await frame.hide();
  }
  function offSave() { ["#esSave", "#esSaveNext"].forEach(function (id) { const b = frame.box.querySelector(id); if (b) b.disabled = true; }); frame.keyboard(); }
  /** No answer came to an add: look for the record before anybody sends it again. */
  async function look(next) {
    frame.notice("No answer came. Looking whether it was saved…");
    let made = null;
    try { made = await o.findMade(); }
    catch (e) {
      if (form !== me) return;
      frame.notice(MAYBE);
      frame.error("The list could not be read either: " + errorText(e));
      const n = frame.box.querySelector("#esSheetNotice");
      const b = document.createElement("button");
      b.setAttribute("type", "button"); b.className = "es-act"; b.setAttribute("data-act", "lookAgain"); b.textContent = "Look again";
      n.appendChild(document.createTextNode(" "));
      n.appendChild(b);
      offSave();
      return;
    }
    if (form !== me) return;
    frame.notice("");
    if (made) { toast("It was saved.", "ok"); await through(next); return; }
    st.maybe = false;
    frame.busy(false);
    ["#esSave", "#esSaveNext"].forEach(function (id) { const b = frame.box.querySelector(id); if (b) b.disabled = false; });
    frame.error("It was not saved: try again.");
  }

  frame.show(o.title, o.body, o);
  return {
    frame,
    close: function (force) { return !open() ? Promise.resolve() : force ? frame.hide() : me.act("close"); },
    dirty: function (on) { st.dirty = !!on; },
    saveOff: function (on) {
      st.off = !!on;
      if (!open()) return;
      if (on) { offSave(); return; }
      ["#esSave", "#esSaveNext"].forEach(function (id) { const b = frame.box.querySelector(id); if (b && !st.busy) b.disabled = false; });
    },
    choose: function (lines, who, others) {
      if (!open()) return Promise.resolve(null);                      // nobody is there to ask: nothing is saved
      frame.busy(false);
      ["#esSave", "#esSaveNext"].forEach(function (id) { const b = frame.box.querySelector(id); if (b) b.disabled = true; });
      st.picks = {};
      if (st.said) { st.said = false; frame.notice(""); }
      frame.clash(lines, who, others || []);
      // while they choose, the boxes under it rest: a word typed now would be in no answer
      const panel = frame.box.querySelector("#esClash");
      const rest = panel ? Array.prototype.filter.call(panel.parentNode.children, function (n) { return n !== panel; }) : [];
      rest.forEach(function (n) { n.setAttribute("inert", ""); });
      const first = panel && panel.querySelector("button");
      if (first) first.focus({ preventScroll: true });
      return new Promise(function (resolve) { st.choose = resolve; }).then(function (r) {
        st.choose = null;
        rest.forEach(function (n) { n.removeAttribute("inert"); });
        const p = frame.box.querySelector("#esClash");
        if (p) p.remove();
        ["#esSave", "#esSaveNext"].forEach(function (id) { const b = frame.box.querySelector(id); if (b) b.disabled = false; });
        if (form === me) frame.busy(st.busy);
        return r;
      });
    },
    clash: function (lines, who) {
      if (!open()) return Promise.resolve("theirs");
      frame.busy(false);
      frame.clash(lines, who);
      return new Promise(function (resolve) { st.clash = resolve; }).then(function (r) {
        const p = frame.box.querySelector("#esClash");
        if (p) p.remove();
        if (form === me) frame.busy(st.busy);
        return r;
      });
    },
  };
}
const MAYBE = "No answer came, so this may have been saved already. Look at the list before you add it again.";
