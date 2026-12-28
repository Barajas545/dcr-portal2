/* What the lists of a project share (DCR Desktop 2 docs/PORTAL-PARITY.md §4.0, §6.2):

   * rowMenu(host, { rows, open, words }): "⋯" on every row. Its button (data-dots), a right-click and a long press open
     the same menu; none of the last two is ever the only way. Words somebody marked keep the browser's own menu, a text
     box too; in the part words names (an opened card's updates) a long press marks words, as everywhere on a phone.
     open(row element, the button) shows it.
   * redraw(list, html, key, none): other rows in the same list, while somebody reads or uses it: the row at the top of the
     screen stays where it is, and the keyboard goes back to the same button of the same row, or to the row's first one
     when that button is gone; when the row left the list (it was ticked off, deleted), to the next one's; when no row is
     left, to the button none() finds. key: the attribute that names a row ("data-log").
   * glow(list, key, ids): rows somebody else just changed light up for a moment.
   * fill(box, html, or): a small part is drawn when it says something else than it was drawn with, never otherwise. The
     keyboard stays on the same button of it; is that gone, it goes to `or`: another button, or a box to write in (that one
     only with a keyboard, a finger's would come up over the page).
   * scrollerOf(n): what scrolls around it.
   * wayBack(el): the way to the same button again in a page that was drawn anew meanwhile: a function -> it, or the first
     button of its row, or null. */

const PRESS_MS = 500, MOVED = 10;

export function rowMenu(host, o) {
  const rowOf = function (n) { return n && n.closest ? n.closest(o.rows) : null; };
  const dots = function (row) { return row.querySelector("[data-dots]"); };
  const inWords = function (n) { return !!o.words && !!n.closest(o.words); };
  host.addEventListener("click", function (e) {
    const b = e.target.closest && e.target.closest("[data-dots]");
    if (b && rowOf(b)) { e.preventDefault(); o.open(rowOf(b), b); }
  });
  host.addEventListener("contextmenu", function (e) {
    const row = rowOf(e.target);
    if (!row || !dots(row) || e.target.closest("textarea, input, select, a") || (e.pointerType === "touch" && inWords(e.target))) return;
    const said = typeof window.getSelection === "function" ? String(window.getSelection()) : "";
    if (said) return;
    e.preventDefault();
    stop();                                                              // (a phone's own long press comes as one of these)
    if (!pressed) o.open(row, dots(row));
  });
  let timer = null, at = null, pressed = false;
  const stop = function () { clearTimeout(timer); timer = null; };
  host.addEventListener("pointerdown", function (e) {
    stop();
    pressed = false;
    if (e.pointerType !== "touch" || !e.isPrimary) return;
    const row = rowOf(e.target);
    if (!row || !dots(row) || e.target.closest("textarea, input, select, a, label, [data-dots], [data-tick]") || inWords(e.target)) return;
    at = { x: e.clientX, y: e.clientY };
    timer = setTimeout(function () {
      timer = null;
      pressed = true;
      // the finger is still down: the tap that ends the press is not a tap on what lies under it now
      const eat = function (c) { c.preventDefault(); c.stopPropagation(); };
      document.addEventListener("click", eat, true);
      const over = function () {
        document.removeEventListener("pointerup", over, true);
        document.removeEventListener("pointercancel", over, true);
        setTimeout(function () { document.removeEventListener("click", eat, true); pressed = false; }, 60);
      };
      document.addEventListener("pointerup", over, true);
      document.addEventListener("pointercancel", over, true);
      o.open(row, dots(row));
    }, PRESS_MS);
  });
  host.addEventListener("pointermove", function (e) { if (timer && at && Math.hypot(e.clientX - at.x, e.clientY - at.y) > MOVED) stop(); });
  ["pointerup", "pointercancel", "scroll"].forEach(function (n) { host.addEventListener(n, stop, true); });
}

export function scrollerOf(n) {
  for (let p = n; p && p !== document.body; p = p.parentElement) {
    if (p.scrollHeight > p.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p;
  }
  return document.scrollingElement || null;
}
const namesOf = function (list, key) { return Array.prototype.map.call(list.querySelectorAll("[" + key + "]"), function (n) { return n.getAttribute(key); }); };
const inList = function (list, key, id) {
  return Array.prototype.find.call(list.querySelectorAll("[" + key + "]"), function (n) { return n.getAttribute(key) === id; }) || null;
};
// the buttons of a row, by which the keyboard finds its way back
const HANDLES = ["data-tick", "data-dots", "data-tk", "data-open", "data-more", "data-goon", "data-again-for", "data-send"];
const ANY = HANDLES.map(function (h) { return "[" + h + "]"; }).join(", ");

export function redraw(list, html, key, none) {
  const box = scrollerOf(list), top = box ? (box === document.scrollingElement ? 0 : box.getBoundingClientRect().top) : 0;
  let anchor = null;
  if (box && box.scrollTop > 0) {
    const n = Array.prototype.find.call(list.querySelectorAll("[" + key + "]"), function (r) { return r.getBoundingClientRect().bottom > top + 1; });
    if (n) anchor = { id: n.getAttribute(key), y: n.getBoundingClientRect().top };
  }
  const on = document.activeElement;
  let back = null;
  if (on && on !== list && list.contains(on)) {
    const handle = HANDLES.find(function (h) { return on.hasAttribute(h); }), row = on.closest("[" + key + "]");
    back = { id: row ? row.getAttribute(key) : "", handle: handle, all: namesOf(list, key) };
  }
  list.innerHTML = html;
  if (anchor) {
    const n = inList(list, key, anchor.id);
    if (n) box.scrollTop += n.getBoundingClientRect().top - anchor.y;
  }
  if (back && back.id) {
    let row = inList(list, key, back.id), b = row && (back.handle ? row.querySelector("[" + back.handle + "]") : null);
    if (!row) {
      const there = namesOf(list, key), at = back.all.indexOf(back.id), is = function (id) { return there.indexOf(id) !== -1; };
      const next = back.all.slice(at + 1).find(is) || back.all.slice(0, at).reverse().find(is);
      row = next ? inList(list, key, next) : null;
      b = row && back.handle ? row.querySelector("[" + back.handle + "]") : null;
    }
    b = b || (row ? row.querySelector(ANY) : none ? none() : null);
    if (b) { try { b.focus({ preventScroll: true }); } catch (e) { /* */ } }
  }
}

const drawnAs = new WeakMap();
export function fill(box, html, or) {
  // (what the browser hands back is spelled its own way: an apostrophe as itself)
  if (!box || (drawnAs.get(box) === html && !!box.innerHTML === !!html)) return;
  const on = document.activeElement, had = !!on && on !== box && box.contains(on);
  const h = had ? HANDLES.concat("data-new-on", "data-new-off", "data-tf", "data-lk", "id").find(function (x) { return on.hasAttribute(x); }) : "", v = h ? on.getAttribute(h) : "";
  drawnAs.set(box, html);
  box.innerHTML = html;
  if (!had) return;
  const same = h ? Array.prototype.find.call(box.querySelectorAll("[" + h + "]"), function (n) { return n.getAttribute(h) === v; }) : null;
  const to = same || (or && (or.tagName === "BUTTON" || finePointer()) ? or : null);
  if (to) to.focus({ preventScroll: true });
}
/** Is there a keyboard at hand (a finger's comes up over the page)? */
export const finePointer = function () { return typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(pointer: fine)").matches; };

export function wayBack(el) {
  const row = el && el.closest ? el.closest("[data-task], [data-log]") : null, key = row ? (row.hasAttribute("data-task") ? "data-task" : "data-log") : "";
  const id = row ? row.getAttribute(key) : "", h = el && el.hasAttribute ? HANDLES.find(function (x) { return el.hasAttribute(x); }) : "", name = el && el.id;
  return function () {
    if (el && el.isConnected) return el;
    if (name && document.getElementById(name)) return document.getElementById(name);
    const now = row ? inList(document, key, id) : null;
    return now ? (h && now.querySelector("[" + h + "]")) || now.querySelector(ANY) : null;
  };
}

export function glow(list, key, ids) {
  ids.forEach(function (id) {
    const n = inList(list, key, String(id));
    if (n) { n.classList.remove("pj-glow"); void n.offsetWidth; n.classList.add("pj-glow"); }
  });
}
