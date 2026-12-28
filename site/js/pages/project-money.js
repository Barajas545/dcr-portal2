/* Project tab Money (DCR Desktop 2 docs/PORTAL-PARITY.md §3.1): what the Portal had on its tabs Payments (the vendor
   bills) and Expenses (the costs), now two parts of one tab with a switch, Bills | Costs, as DCR Desktop 2 keeps them
   together. Each part is its own module, fetched when it is opened, with its own tiles; what the client owes is on the
   Invoices tab (project-invoices.js).

   An address names the part: ?tab=money is Bills, ?tab=money&part=costs is Costs (map/project-tabs.js).

   Loaded only for people with the financials switch (project.js imports it on demand). */

import { MONEY_PARTS } from "../map/project-tabs.js";
import { bring, watchWait } from "./patience.js";

const CODE = {
  bills: function () { return import("./project-payments.js"); },
  costs: function () { return import("./project-expenses.js"); },
};
let host = null, cx = null, now = "";
const mods = {};                           // the parts opened so far
const coming = {};

function pane(key) { return host.querySelector('[data-part-pane="' + key + '"]'); }

export function render(ctx, el) {
  host = el;
  cx = ctx;
  host.innerHTML = '<div class="pj-bar pj-parts" role="group" aria-label="Money">' + MONEY_PARTS.map(function (p) {
    return '<button type="button" class="pj-chip" data-part="' + p.key + '" aria-pressed="false">' + p.title + "</button>";
  }).join("") + "</div>" + MONEY_PARTS.map(function (p) {
    return '<div class="pj-part" data-part-pane="' + p.key + '" hidden></div>';
  }).join("");
  host.addEventListener("click", function (e) {
    const t = e.target && e.target.closest ? e.target : null;
    const b = t && t.closest("[data-part]");
    if (b) { show(b.getAttribute("data-part")); return; }
    const again = t && t.closest("[data-again]");
    if (again && mods[now]) { e.stopPropagation(); watchWait(pane(now), mods[now].read(cx), readNow); }
  });
  return show((ctx.open && ctx.open.part) || MONEY_PARTS[0].key);
}
function readNow() { return mods[now] ? mods[now].read(cx) : Promise.resolve(); }

/** Opens one part ("bills", "costs"); resolves when its first read is over. */
export function show(part) {
  const key = CODE[part] ? part : MONEY_PARTS[0].key;
  now = key;
  host.querySelectorAll("[data-part]").forEach(function (b) {
    const on = b.getAttribute("data-part") === key;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  MONEY_PARTS.forEach(function (p) { pane(p.key).hidden = p.key !== key; });
  if (cx.placed) cx.placed({ place: "money", part: key });        // the page writes the address
  if (mods[key]) { if (mods[key].shown) mods[key].shown(); return Promise.resolve(); }
  if (coming[key]) return coming[key];
  const title = MONEY_PARTS.find(function (p) { return p.key === key; }).title;
  coming[key] = bring(pane(key), {
    title: title, errorText: cx.errorText,
    load: CODE[key],
    draw: function (m) { mods[key] = m; return m.render(cx, pane(key)); },
    again: function () { return mods[key].read(cx); },
  }).then(function (ok) { delete coming[key]; return ok; });
  return coming[key];
}

/** Reads the open part again ("Try again"). */
export function read() { return readNow(); }

/** Is this row among those a part shows (project.js)? */
export function shows(table, id, row) {
  return Object.keys(mods).some(function (k) { return typeof mods[k].shows === "function" && mods[k].shows(table, id, row); });
}
/** A change arrived (live) for one part: the parts never opened read nothing. */
export function reload(ctx, part) {
  if (mods[part] && typeof mods[part].reload === "function") mods[part].reload(ctx);
}
