/* Project tab Invoices (DCR Desktop 2 docs/PORTAL-PARITY.md §3.1): money in - the project's invoices to the client (total
   of the lines, collected, outstanding) and the client's payments. The lower half of what was called Payments until PP1;
   its own tab as in DCR Desktop 2, which writes and sends them (step PP11).

   Read only. Loaded only for people with the financials switch (project.js imports it on demand). */

import * as repo from "../repo/ledger.js";
import { decorateInvoice, invoiceTotals, paymentText } from "../map/payments.js";
import { money } from "../map/ledger.js";
import { ymd, fmtDay } from "../map/pacific.js";
import { readFailed, readWell, makeReads, readAnew } from "./patience.js";

let host = null, timer = null;
const reads = makeReads();
const st = { ctx: null, read: false, rows: [] };
/** A bill's own words (its description, a payment's note): without an amount for "Sees money" without "Sees prices". */
const words = (t) => st.ctx.words("invoice")(t);
const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function render(ctx, el) {
  host = el;
  st.ctx = ctx;
  host.classList.add("pjm");
  host.innerHTML = '<div class="pj-empty">Loading invoices…</div>';
  host.addEventListener("click", function (e) {
    const b = e.target && e.target.closest ? e.target.closest("#ivReload") : null;
    if (b) load();
  });
  return load();
}

/** Reads it again ("Try again"). */
export function read() { return load(); }

/** A change arrived (live): read again, once per burst. */
export function reload() {
  if (!host) return;
  clearTimeout(timer);
  timer = setTimeout(function () { readAnew(host, !st.read, load); }, 400);
}

/** Is this one of an invoice shown here (project.js: a payment or a line tells its invoice; one deleted for good its own
    number alone)? While a read is on its way nobody knows: yes. */
export function shows(table, id, row) {
  if (reads.busy()) return true;
  const same = function (a, b) { return b !== undefined && b !== null && String(a) === String(b); };
  return st.rows.some(function (i) { return same(i.id, row && row.invoice_id) || (i[table] || []).some(function (x) { return same(x.id, id); }); });
}

async function load() {
  if (!host) return;
  const my = reads.next();
  try {
    const got = await repo.projectInvoices(st.ctx.pid);
    if (reads.late(my)) return;
    reads.drew(my);
    st.read = true;
    st.rows = got;
    readWell(host);
    paint(got);
  } catch (e) {
    if (!reads.last(my)) return;
    readFailed(st.ctx, host, e, st.read ? null : host);
  }
}

function chip(text, tone) { return '<span class="pjm-chip ' + esc(tone) + '">' + esc(text) + "</span>"; }

function paint(got) {
  const today = ymd(new Date());
  const invoices = got.map((i) => decorateInvoice(i, today));
  const it = invoiceTotals(invoices);

  const summary = '<div class="pjm-sum">' +
    '<div class="hi"><span>Invoiced to the client</span><b>' + esc(money(it.invoiced)) + "</b><small>" + it.sentCount + " sent" +
      (it.draftCount ? " · " + esc(money(it.drafts)) + " in " + it.draftCount + " draft" + (it.draftCount === 1 ? "" : "s") + ", not sent" : "") + "</small></div>" +
    "<div><span>Collected</span><b>" + esc(money(it.collected)) + "</b></div>" +
    '<div class="' + (it.overdue ? "warn" : "") + '"><span>Outstanding</span><b>' + esc(money(it.outstanding)) + "</b>" +
      (it.overdue ? "<small>" + it.overdue + " overdue</small>" : "") + "</div>" +
    "</div>";

  let invRows = "";
  invoices.forEach((iv) => {
    invRows += "<tr><td><b>" + esc(iv.number) + "</b>" + (iv.description ? '<span class="vd">' + esc(words(iv.description)) + "</span>" : "") + "</td>" +
      '<td class="dt">' + esc(iv.date ? fmtDay(iv.date) : "") + (iv.dueDate ? '<span class="vd">due ' + esc(fmtDay(iv.dueDate)) + "</span>" : "") + "</td>" +
      "<td>" + chip(iv.overdue ? "Overdue" : iv.statusText, iv.overdue ? "danger" : iv.status === "paid" ? "success" : iv.voided ? "muted" : iv.status === "sent" ? "info" : "warning") + "</td>" +
      '<td class="num">' + esc(money(iv.total)) + '</td><td class="num">' + (iv.paid ? esc(money(iv.paid)) : "") + '</td><td class="num">' +
      // a draft was never sent: nothing is outstanding on it yet (Desktop 2's figures)
      (iv.draft ? '<span class="pj-sub" style="display:inline">not sent</span>' : iv.balance ? "<b>" + esc(money(iv.balance)) + "</b>" : "") + "</td></tr>";
    iv.payments.forEach((p) => {
      invRows += '<tr class="pay"><td colspan="3">' + esc(words(paymentText(p, fmtDay))) + '</td><td class="num" colspan="2">' + esc(money(p.amount)) + "</td><td></td></tr>";
    });
  });
  const invHtml = '<div class="pjm-h"><h3>Money in — invoices to the client</h3><span class="pj-sub">Written and sent from DCR Desktop 2.</span></div>' +
    (invoices.length ? '<div class="pj-tblwrap"><table class="pj-tbl pjm-tbl"><thead><tr><th>Invoice</th><th>Date</th><th>Status</th>' +
      '<th class="num">Total</th><th class="num">Collected</th><th class="num">Outstanding</th></tr></thead><tbody>' + invRows +
      '<tr class="grand"><td colspan="3">TOTALS (sent and paid invoices; drafts and void ones count for nothing)</td><td class="num">' + esc(money(it.invoiced)) + '</td><td class="num">' +
      esc(money(it.collected)) + '</td><td class="num">' + esc(money(it.outstanding)) + "</td></tr></tbody></table></div>"
      : '<div class="pj-empty">No invoices for this project.</div>');

  host.innerHTML = '<div class="pj-bar"><button class="pj-btn pj-btn-sm" id="ivReload" type="button" title="Read again">↻</button>' +
    '<span class="pj-sub" style="margin:0">Read only here.</span></div>' +
    summary + invHtml;
}
