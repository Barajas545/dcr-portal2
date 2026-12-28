/* The bar at the foot of a phone (DCR Desktop 2 docs/PORTAL-PARITY.md §3.2): four places by the person's work
   (map/project-tabs.js thumbPlaces) and "+" for who may add something. A place is a tab or a side section. The bar stays
   under an open section, so one tap leads from Activity to Files; it goes while the keyboard is open, and the message
   with Undo stands on it (pages/foot.js).

   makeBar(o): { host, places: [{key, title, side}], add (is there a "+"), pick(place), plus(button), now() -> the key
   that is open }. -> { paint(), measure() }. Drawn on every width, shown under 700 px (project.html). */

import { setFoot, keyboardPx, onView } from "./foot.js";

/* Lines of 24 x 24; no picture of a device's own font, so every phone shows the same. */
const LINES = Object.freeze({
  activity: "M4 5h16v11H9l-5 4z M8 9h8 M8 12h5",
  notes: "M6 3h9l4 4v14H6z M15 3v4h4 M9 12h7 M9 16h7",
  tasks: "M4 6l2 2 3-4 M12 6h8 M4 13l2 2 3-4 M12 13h8 M4 20l2 2 3-4 M12 20h8",
  facts: "M4 20V10 M10 20V4 M16 20v-7 M22 20H2",
  files: "M3 6h6l2 2h10v11H3z",
  journal: "M5 4h13v16H7a2 2 0 0 1-2-2z M9 8h6 M9 12h6 M5 18a2 2 0 0 1 2-2h11",
  add: "M12 5v14 M5 12h14",
});
const NS = "http://www.w3.org/2000/svg";
function sign(key) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", LINES[key] || LINES.files);
  svg.appendChild(p);
  return svg;
}

export function makeBar(o) {
  const host = o.host;
  function place(key, title, more) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tb-b" + (more || "");
    b.appendChild(sign(key));
    const t = document.createElement("span");
    t.textContent = title;
    b.appendChild(t);
    host.appendChild(b);
    return b;
  }
  host.textContent = "";
  o.places.forEach(function (p) {
    const b = place(p.key, p.title);
    b.setAttribute("data-place", p.key);
    b.setAttribute("data-name", p.title);
    if (p.side) { b.setAttribute("data-side", p.key); b.setAttribute("aria-controls", "pane-" + p.key); }
    b.addEventListener("click", function () { o.pick(p); });
  });
  if (o.add) {
    const b = place("add", "Add", " plus");
    b.id = "tbAdd";
    b.setAttribute("aria-haspopup", "menu");
    b.setAttribute("aria-expanded", "false");
    b.addEventListener("click", function () { o.plus(b); });
  }
  host.hidden = false;

  /** Which place is open now. */
  function paint() {
    const at = o.now();
    host.querySelectorAll("[data-place]").forEach(function (b) {
      const on = b.getAttribute("data-place") === at;
      b.classList.toggle("on", on);
      if (on) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
    });
  }
  let last = "";
  function measure() {
    const keys = keyboardPx();
    const root = document.documentElement;
    document.body.classList.toggle("tb-away", keys > 0);
    root.style.setProperty("--dcr-keys", keys + "px");
    const h = host.offsetParent === null && getComputedStyle(host).display === "none" ? 0 : host.getBoundingClientRect().height;
    const said = h + "/" + keys;
    if (said === last) return;
    last = said;
    setFoot("bar", h || keys);                        // no bar over an open keyboard: the message stands on the keys
  }
  onView(measure);
  measure();
  paint();
  return { paint: paint, measure: measure };
}
