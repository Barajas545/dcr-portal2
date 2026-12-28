/* What stands at the foot of the screen (DCR Desktop 2 docs/PORTAL-PARITY.md §3.2, "One foot"): the thumb bar of a phone
   (pages/thumb-bar.js), the box of Activity over it (pages/project-log.js) and the Save row of a sheet that fills it
   (pages/sheet.js). Each says its height here; the
   highest one is --dcr-foot-h, and the message with Undo (css/styles.css .dcr2-toasts) stands on it instead of lying
   over a button. A height is the whole box, with the phone's safe area in it: the message takes the larger of the two,
   so that area is counted once. */

const feet = new Map();

/** name's height in px; 0 or nothing: it is gone. */
export function setFoot(name, px) {
  const n = Math.max(0, Math.round(Number(px) || 0));
  if (n) feet.set(name, n); else feet.delete(name);
  const most = Array.from(feet.values()).reduce(function (a, b) { return Math.max(a, b); }, 0);
  if (typeof document === "undefined" || !document.documentElement || !document.documentElement.style.setProperty) return most;
  if (most) document.documentElement.style.setProperty("--dcr-foot-h", most + "px");
  else document.documentElement.style.removeProperty("--dcr-foot-h");
  return most;
}

/** How much of the window's lower part the phone's keyboard covers, in px (0: it is not open). A browser's bars take a
    few px too, and a page somebody zoomed into is not a keyboard. */
export function keyboardPx(win) {
  const w = win || (typeof window !== "undefined" ? window : null);
  const vv = w && w.visualViewport;
  if (!vv || !(vv.scale <= 1.01)) return 0;
  const px = Math.max(0, Math.round(w.innerHeight - vv.height - vv.offsetTop));
  return px > 60 ? px : 0;
}

/** fn() whenever the window's size, or the part of it a keyboard leaves, changes. -> a way to stop. */
export function onView(fn, win) {
  const w = win || (typeof window !== "undefined" ? window : null);
  if (!w || typeof w.addEventListener !== "function") return function () {};
  const vv = w.visualViewport;
  w.addEventListener("resize", fn);
  if (vv && vv.addEventListener) { vv.addEventListener("resize", fn); vv.addEventListener("scroll", fn); }
  return function () {
    w.removeEventListener("resize", fn);
    if (vv && vv.removeEventListener) { vv.removeEventListener("resize", fn); vv.removeEventListener("scroll", fn); }
  };
}
