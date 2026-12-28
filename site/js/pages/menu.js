/* One menu for the project pages (DCR Desktop 2 docs/PORTAL-PARITY.md §4.0): "⋯", "+", the numbers of a client who has
   several, who is here. From the thumb on a phone (a sheet at the foot), beside its button elsewhere. The phone's Back
   closes it (pages/layers.js), Esc, × and a tap beside it too.

     openMenu({ title, items, from, find, later, closed })
       title   said at the top of a phone's sheet, and to a screen reader
       items   [{ label, note, href, blank, run, danger, line, on, stay }]: href opens an address (blank: a new tab), run
               does something here, neither is a line to read; danger: in red, and last by the caller's order; line: a
               rule above it; on: a tick; stay: the menu stays open over it (the caller shows other lines: show, below)
       from    the button it belongs to: the menu stands at it, and the keyboard goes back to it
       find    { placeholder, items(words) }: a box over the list, its lines asked again for every word typed
       later   the lines are still being read: what stands there now makes way for them (show, below)
       closed  called once it is off the screen
     -> { close(), show(items) }: other lines in the same menu; nothing happens once it is closed.

   At a phone's foot it stands on the keyboard while that is open, and a menu with a box keeps the height of its longest
   list: it does not jump while somebody types.

   What a person may not do is not in the list: the caller leaves it out. Every word goes in as text. */

import { layers } from "./layers.js";
import { keyboardPx, onView } from "./foot.js";

const NARROW = 700;
let now = null;

function node(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

export function menuOpen() { return !!now; }
export function closeMenu() { return now ? now.close() : Promise.resolve(); }

export function openMenu(opts) {
  const o = opts || {};
  if (now) now.close();
  const from = o.from || null;
  const before = document.activeElement;
  const reads = !o.find && !o.later && !(o.items || []).some(function (it) { return it && (it.href || it.run); });       // nothing to pick: words to read
  const back = node("div", "mn-back");
  const box = node("div", "mn");
  box.tabIndex = -1;
  const list = node("div", "mn-list");
  if (o.find || reads) box.setAttribute("role", "dialog"); else list.setAttribute("role", "menu");
  if (o.find || reads) box.setAttribute("aria-modal", "true");
  (o.find || reads ? box : list).setAttribute("aria-label", o.title || "Menu");
  const head = node("div", "mn-head");
  head.appendChild(node("b", "", o.title || ""));
  const x = node("button", "mn-x", "✕");
  x.type = "button";
  x.setAttribute("aria-label", "Close");
  head.appendChild(x);
  box.appendChild(head);
  let words = null;
  if (o.find) {
    words = node("input", "mn-find");
    words.type = "search";
    words.placeholder = o.find.placeholder || "";
    words.setAttribute("aria-label", o.find.placeholder || o.title || "Search");
    words.autocomplete = "off";
    words.addEventListener("input", function () { draw(o.find.items(words.value.trim())); });
    box.appendChild(words);
  }
  box.appendChild(list);
  back.appendChild(box);

  function draw(items) {
    list.textContent = "";
    (items || []).filter(Boolean).forEach(function (it) {
      const goes = !!(it.href || it.run);
      const n = node(it.href ? "a" : goes ? "button" : "div", "mn-i" + (it.danger ? " danger" : "") + (it.line ? " line" : "") + (goes ? "" : " say"));
      if (it.href) {
        n.href = it.href;
        if (it.blank) { n.target = "_blank"; n.rel = "noopener"; }
      } else if (goes) n.type = "button";
      if (goes && !o.find) { n.setAttribute("role", "menuitem"); n.tabIndex = -1; }
      n.appendChild(node("span", "mn-l", it.label));
      if (it.note) n.appendChild(node("span", "mn-n", it.note));
      if (it.on) n.appendChild(node("span", "mn-n", "✓"));
      if (goes) n.addEventListener("click", function (e) { pick(it, e); });
      list.appendChild(n);
    });
    if (o.find && !list.firstChild) list.appendChild(node("div", "mn-i say", "Nothing found."));
  }

  function pick(it, e) {
    if (it.href && (it.blank || e.ctrlKey || e.metaKey || e.shiftKey)) { setTimeout(close, 0); return; }      // the browser opens it
    e.preventDefault();
    if (it.stay) { it.run(); return; }
    const gone = close();
    // the menu's step leaves the history first: an address opened over it would be taken back by that
    if (it.href) gone.then(function () { location.href = it.href; });
    else it.run();
  }

  function stops() {
    return Array.prototype.slice.call(box.querySelectorAll("a[href], button, input")).filter(function (n) { return n.offsetParent !== null; });
  }
  function lines() { return Array.prototype.slice.call(list.querySelectorAll("a[href], button")); }
  function onKey(e) {
    if (document.querySelector(".dcr-mo.open")) return;                   // a question over it has its own keys
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key === "Tab") {
      const all = stops(), at = all.indexOf(document.activeElement);
      e.preventDefault();
      if (all.length) all[(at + (e.shiftKey ? all.length - 1 : 1) + (at === -1 && e.shiftKey ? 1 : 0)) % all.length].focus();
      return;
    }
    const all = lines(), at = all.indexOf(document.activeElement);
    const typing = document.activeElement === words;
    const to = e.key === "ArrowDown" ? (at + 1) % all.length : e.key === "ArrowUp" ? (at <= 0 ? all.length - 1 : at - 1)
      : !typing && e.key === "Home" ? 0 : !typing && e.key === "End" ? all.length - 1 : -1;
    if (to >= 0 && all.length) { e.preventDefault(); all[to].focus(); }
    else if (typing && e.key === "Enter" && all.length) { e.preventDefault(); all[0].click(); }
  }

  let tall = 0;
  function place() {
    const narrow = window.innerWidth < NARROW || !from || !from.isConnected;
    back.classList.toggle("foot", narrow);
    back.style.bottom = narrow ? keyboardPx() + "px" : "";
    box.style.left = box.style.top = box.style.maxHeight = box.style.height = "";
    if (narrow && o.find) { tall = Math.max(tall, box.offsetHeight); box.style.height = tall + "px"; }
    if (narrow) return;
    const at = from.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, room = 8;
    // (a tablet's keyboard lies over the page: the menu ends where it begins)
    const end = window.innerHeight - keyboardPx(), top = Math.min(at.top, end);
    const under = end - at.bottom - room * 2, over = top - room * 2;
    const up = h > under && over > under, most = Math.max(160, up ? over : under), high = Math.min(h, most);
    box.style.maxHeight = most + "px";
    box.style.left = Math.max(room, Math.min(at.right - w, window.innerWidth - w - room)) + "px";
    box.style.top = Math.max(room, Math.min(up ? top - room / 2 - high : at.bottom + room / 2, end - room - high)) + "px";
  }

  function off() {
    if (now !== me) return;
    now = null;
    document.removeEventListener("keydown", onKey, true);
    stopView();
    back.remove();
    if (from && from.setAttribute) from.setAttribute("aria-expanded", "false");
    const to = from && from.isConnected && from.offsetParent !== null ? from : before && before.isConnected ? before : null;
    if (to && typeof to.focus === "function") { try { to.focus({ preventScroll: true }); } catch (e) { /* */ } }
    if (typeof o.closed === "function") o.closed();
  }
  let layer = null;
  function close() {
    if (now !== me) return Promise.resolve();
    return layer ? layer.done() : Promise.resolve(off());
  }
  const me = { close: close };

  now = me;
  draw(o.find ? o.find.items("") : o.items);
  document.body.appendChild(back);
  place();
  if (from && from.setAttribute) from.setAttribute("aria-expanded", "true");
  layer = layers.open({ name: "menu", close: off });
  x.addEventListener("click", close);
  back.addEventListener("click", function (e) { if (e.target === back) close(); });
  document.addEventListener("keydown", onKey, true);
  const stopView = onView(place);
  // the first line has the keyboard (a finger sees no ring: :focus-visible); a phone's keyboard stays down until the box is tapped
  const first = words && window.matchMedia && window.matchMedia("(pointer: fine)").matches ? words : words || reads ? box : lines()[0] || box;
  try { first.focus({ preventScroll: true }); } catch (e) { /* */ }
  return { close: close, show: function (items) {
    if (now !== me) return;
    const at = lines().indexOf(document.activeElement), high = list.scrollTop, on = box.contains(document.activeElement);
    draw(items);
    place();
    list.scrollTop = high;
    if (on && document.activeElement !== words) { try { (lines()[Math.max(0, at)] || lines()[0] || box).focus({ preventScroll: true }); } catch (e) { /* */ } }
  } };
}

/** Puts words on the clipboard; true when they are there. */
export async function copyWords(text) {
  const t = String(text === null || text === undefined ? "" : text);
  if (!t) return false;
  try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(t); return true; } } catch (e) { /* the older way */ }
  const box = document.createElement("textarea");
  box.value = t;
  box.setAttribute("readonly", "");
  box.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px;";
  document.body.appendChild(box);
  const on = document.activeElement;
  box.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
  box.remove();
  if (on && on.focus) { try { on.focus({ preventScroll: true }); } catch (e) { /* */ } }
  return ok;
}
