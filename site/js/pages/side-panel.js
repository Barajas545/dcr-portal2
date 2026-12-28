/* The frame of the side sections - Activity, Open tasks, later Project notes and Facts (DCR Desktop 2
   docs/PORTAL-PARITY.md §3.2): beside the page on a wide window, over it from the right on a tablet or a small laptop,
   the whole screen above the thumb bar on a phone. A section is a module that does not know which of the three it stands
   in; map/project-tabs.js frameOf decides it by the window's width and the pin, never by the device's name.

   * Over the page a section is a layer: the phone's Back, Esc, × and a tap beside it close it (pages/layers.js), and what
     lies under it cannot be reached with the keyboard meanwhile. Beside the page it is a part of the page: × hides it,
     Esc does while it has the keyboard.
   * Nothing typed is lost by closing: the section stays as it is, out of sight, and a dot says that words wait in it
     (holds). Desktop 2 keeps its bar open instead; a phone has no room for that.
   * Remembered by account on this device: which section, open or closed beside the page, pinned, its width.

   makeSide(o): { host, page (the nodes under it), uid, sections (sideRow), draw(key, pane), holds(key), changed(),
   buttons() (every button that opens a section: [data-side]) }. Browser module; every word goes in as text. */

import { frameOf, mayPin, sideWidth, SIDE_WIDTHS, SIDE_WIDTH } from "../map/project-tabs.js";
import { layers } from "./layers.js";
import { store } from "./shell.js";

const KEY = "dcr2:pjSide:";
/** What is remembered, whatever stands in the storage. */
export function readPrefs(text, keys) {
  let p = null;
  try { p = JSON.parse(text || "null"); } catch (e) { p = null; }
  const o = p && typeof p === "object" ? p : {};
  return {
    section: keys.indexOf(o.section) !== -1 ? o.section : keys[0] || "",
    shown: o.shown !== false,                       // beside the page it is open the first time
    pinned: o.pinned === true,
    width: SIDE_WIDTHS.indexOf(o.width) !== -1 ? o.width : SIDE_WIDTH,
  };
}

const WAITS = "words not sent yet";

export function makeSide(o) {
  const host = o.host, keys = o.sections.map(function (s) { return s.key; });
  const prefs = readPrefs(store.get(KEY + o.uid, ""), keys);
  let cur = "", asked = false, frame = frameOf(window.innerWidth, prefs.pinned), layer = null, opener = null, staying = false;

  const pane = function (key) { return document.getElementById("pane-" + key); };
  const titleOf = function (key) { return (o.sections.find(function (s) { return s.key === key; }) || {}).title || ""; };
  function remember() { store.set(KEY + o.uid, JSON.stringify(prefs)); }

  /* ── its head and its panes, once ─────────────────────────────────── */
  function button(cls, act, sign) {
    const b = document.createElement("button");
    b.type = "button"; b.className = cls;
    b.setAttribute("data-ps", act);
    if (sign) b.textContent = sign;
    return b;
  }
  const head = document.createElement("div");
  head.className = "ps-head";
  const tabs = document.createElement("div");
  tabs.className = "ps-tabs";
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Beside the page");
  const body = document.createElement("div");
  body.className = "ps-body";
  o.sections.forEach(function (s) {
    const b = button("ps-tab", "tab");
    b.id = "side-" + s.key;
    b.setAttribute("role", "tab");
    b.setAttribute("data-side", s.key);
    b.setAttribute("aria-controls", "pane-" + s.key);
    b.appendChild(document.createTextNode(s.title));
    tabs.appendChild(b);
    const p = document.createElement("div");
    p.className = "ps-pane"; p.id = "pane-" + s.key;
    p.setAttribute("role", "tabpanel");
    p.setAttribute("aria-labelledby", "side-" + s.key);
    const w = document.createElement("div");
    w.className = "pj-empty";
    w.textContent = "Loading…";
    p.appendChild(w);
    body.appendChild(p);
  });
  const widthBtn = button("ps-b", "width", "⇔"), pinBtn = button("ps-b", "pin", "📌"), closeBtn = button("ps-b", "close", "✕");
  [tabs, widthBtn, pinBtn, closeBtn].forEach(function (n) { head.appendChild(n); });
  host.appendChild(head);
  host.appendChild(body);
  const shade = document.createElement("div");
  shade.className = "ps-shade";
  shade.hidden = true;
  host.parentNode.insertBefore(shade, host);

  /* ── how it stands ────────────────────────────────────────────────── */
  function paint() {
    const over = frame !== "beside", open = !!cur;
    host.hidden = !open;
    shade.hidden = !(open && frame === "drawer");
    host.setAttribute("data-frame", frame);
    host.setAttribute("role", over ? "dialog" : "complementary");
    // (on a phone the thumb bar under it stays in use: that is no modal dialog)
    if (frame === "drawer") host.setAttribute("aria-modal", "true"); else host.removeAttribute("aria-modal");
    host.setAttribute("aria-label", cur ? titleOf(cur) : "Beside the page");
    host.style.setProperty("--ps-w", sideWidth(window.innerWidth, prefs.width, frame) + "px");
    document.body.classList.toggle("ps-full", open && frame === "sheet");         // (the page under it does not scroll)
    (o.page || []).forEach(function (n) { if (n) n.inert = open && over; });
    o.sections.forEach(function (s) {
      const on = s.key === cur;
      pane(s.key).classList.toggle("on", on);
      const b = document.getElementById("side-" + s.key);
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    const wide = frame === "beside", pins = mayPin(window.innerWidth);
    pinBtn.hidden = !pins;
    pinBtn.setAttribute("aria-pressed", String(prefs.pinned));
    say(pinBtn, prefs.pinned ? "Pinned: it stays beside the page. Press to unpin it (it hides)." : "Pin: keep it beside the page");
    widthBtn.hidden = !wide;
    say(widthBtn, "Width: " + prefs.width + ". Press for the next one");
    say(closeBtn, wide && prefs.pinned && pins ? "Hide. It stays pinned." : wide ? "Hide" : "Close");
    dots();
  }
  function say(b, words) { b.title = words; b.setAttribute("aria-label", words); }

  /** The dot on every button of a section that holds words nobody sent (§2.1 H4). */
  function dots() {
    const held = {};
    keys.forEach(function (k) { held[k] = !!(o.holds && o.holds(k)); });
    o.buttons().forEach(function (b) {
      const k = b.getAttribute("data-side");
      if (!(k in held)) return;
      if (held[k]) b.setAttribute("data-dot", ""); else b.removeAttribute("data-dot");
      const name = b.getAttribute("data-name") || titleOf(k);
      if (held[k]) b.setAttribute("aria-label", name + ", " + WAITS); else b.removeAttribute("aria-label");
      if (b.getAttribute("role") !== "tab") b.setAttribute("aria-expanded", String(k === cur));
    });
  }

  function focusIn() {
    const b = document.getElementById("side-" + cur);
    if (b) { try { b.focus({ preventScroll: true }); } catch (e) { /* */ } }
  }

  /** Opens a section, or turns the open one into another. how: {asked: the address named it (or somebody pressed it),
      quiet: by itself with the page, focus: the keyboard goes in} */
  function open(key, how) {
    const h = how || {};
    if (keys.indexOf(key) === -1) return false;
    const was = cur;
    if (!was) { frame = frameOf(window.innerWidth, prefs.pinned); opener = h.quiet ? null : document.activeElement; }
    cur = key;
    asked = !h.quiet;
    prefs.section = key;
    if (frame === "beside" && !h.quiet) prefs.shown = true;
    if (!h.quiet) remember();
    paint();
    if (!was && frame !== "beside") lay();
    else if (h.focus) focusIn();
    o.draw(key, pane(key));
    o.changed();
    return true;
  }
  /** Over the page it is a layer of Back's. */
  function lay() {
    layer = layers.open({ name: "section", words: { side: cur }, close: function () { layer = null; if (!staying) hide(true); } });
    if (!host.contains(document.activeElement)) focusIn();             // (a window made narrower: the keyboard stays in its box)
  }
  function hide(keysBack) {
    if (!cur) return;
    const key = cur, had = keysBack || host.contains(document.activeElement);
    cur = "";
    asked = false;
    paint();
    if (had) {
      // the keyboard goes back to where it came from, or to this section's own button
      const own = o.buttons().find(function (b) { return b.getAttribute("data-side") === key && !host.contains(b) && b.offsetParent !== null; });
      const to = opener && opener.isConnected && opener !== document.body && !host.contains(opener) && opener.offsetParent !== null ? opener : own;
      if (to) { try { to.focus({ preventScroll: true }); } catch (e) { /* */ } }
    }
    opener = null;
    o.changed();
  }
  /** Somebody closed it (quiet: the page did, which nobody has to remember): resolves when its step of Back is gone too. */
  function close(quiet) {
    if (!cur) return Promise.resolve();
    if (frame === "beside") { if (quiet !== true) { prefs.shown = false; remember(); } hide(); return Promise.resolve(); }
    return layer ? layer.done() : Promise.resolve(hide(true));
  }
  /** Its own button: opens it, turns to it, or closes it when it is the open one (as Desktop 2). */
  function toggle(key) { if (cur === key) close(); else open(key, { focus: false }); }

  /** The window is another one now (a tablet was turned, a window pulled wider, the pin pressed). */
  function refit() {
    const next = frameOf(window.innerWidth, prefs.pinned), before = frame;
    if (next === before) { if (cur) paint(); return; }
    frame = next;
    if (!cur) {
      if (next === "beside" && prefs.shown && prefs.section) open(prefs.section, { quiet: true });
      return;
    }
    if (next === "beside") {                                    // over -> beside: it stays, its step of Back goes
      prefs.shown = true;
      remember();
      staying = true;
      const l = layer;
      layer = null;
      if (l) l.done();
      staying = false;
      paint();
      o.changed();
    } else if (before === "beside") {                           // beside -> over: it would cover the page
      if (host.contains(document.activeElement) && document.activeElement !== document.body) { paint(); lay(); o.changed(); }
      else hide();
    } else paint();                                             // a phone turned: the same layer, another shape
  }

  host.addEventListener("click", function (e) {
    const b = e.target && e.target.closest ? e.target.closest("[data-ps]") : null;
    if (!b) return;
    const act = b.getAttribute("data-ps");
    if (act === "tab") { if (b.getAttribute("data-side") !== cur) open(b.getAttribute("data-side")); return; }
    if (act === "close") { close(); return; }
    if (act === "width") {
      prefs.width = SIDE_WIDTHS[(SIDE_WIDTHS.indexOf(prefs.width) + 1) % SIDE_WIDTHS.length];
      remember();
      paint();
      return;
    }
    if (act === "pin") {
      prefs.pinned = !prefs.pinned;
      if (prefs.pinned) { prefs.shown = true; remember(); refit(); return; }
      remember();
      hide();
      frame = frameOf(window.innerWidth, false);
    }
  });
  tabs.addEventListener("keydown", function (e) {
    const at = keys.indexOf((document.activeElement && document.activeElement.getAttribute("data-side")) || "");
    if (at === -1 || e.altKey || e.ctrlKey || e.metaKey) return;
    const to = e.key === "ArrowRight" ? (at + 1) % keys.length : e.key === "ArrowLeft" ? (at + keys.length - 1) % keys.length : -1;
    if (to === -1) return;
    e.preventDefault();
    open(keys[to], { focus: true });
  });
  shade.addEventListener("click", function () { close(); });
  host.addEventListener("input", dots);
  window.addEventListener("resize", refit);
  paint();

  return {
    open: open, close: close, toggle: toggle, dots: dots, refit: refit,
    current: function () { return cur; },
    /** What the address says: the open section, but for one that opened by itself with the page. */
    named: function () { return asked ? cur : ""; },
    frame: function () { return frame; },
    /** The page opened without a word about a section: beside a wide page it is there as it was left. */
    start: function () { if (frame === "beside" && prefs.shown && prefs.section) open(prefs.section, { quiet: true }); },
    /** Esc: true when it was this frame's. */
    escape: function () {
      if (!cur) return false;
      if (frame === "beside" ? !host.contains(document.activeElement) : layers.top() !== "section") return false;
      close();
      return true;
    },
    pane: pane,
  };
}
