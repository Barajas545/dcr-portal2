/* Project tab Money, the part Bills (DCR Desktop 2 docs/PORTAL-PARITY.md §3.1; P5b, MODULES §3 "Project tabs Expenses,
   Payments"; BLUEPRINT 3.3.11 "The Books", "Bill approval page"): money out - the project's vendor bills, each with its
   state as DCR Desktop 2 names it (needs document, waiting approval, approved, part paid, paid, overdue, void:
   map/payments.js), the approved amount, paid, still owed, the pay method, and under it every payment (day, method,
   check number, payee, memo, and who was told a check or cash is ready to pick up). What the client owes is on the
   Invoices tab (project-invoices.js); both were one tab called Payments until PP1.

   Read only. A bill is approved on its own page (bill.html: an admin, or a manager with the approve switch —
   accountants never); payments are recorded on The Books' check desk or in DCR Desktop 2. The database caps every
   payment at the approved amount and checks the method; nothing here can get round it.

   Loaded only for people with the financials switch (project-money.js imports it on demand). */

import * as repo from "../repo/ledger.js";
import { decorateBill, billOrder, billTotals, paymentText, toldText, pickupPayment, PAY_METHOD_LABELS } from "../map/payments.js";
import { money } from "../map/ledger.js";
import { ymd, fmtDay } from "../map/pacific.js";
import { readFailed, readWell, makeReads, readAnew } from "./patience.js";

let host = null, timer = null;
const reads = makeReads();
const st = { ctx: null, read: false, rows: [] };
const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** An admin, or a manager holding approve and financials (app.can_approve) — the page's words only. */
function approver(me) {
  return !!me && me.active !== false && (me.role === "admin" || (me.role === "manager" && !!me.can_approve_payments && !!me.can_see_financials));
}

export function render(ctx, el) {
  host = el;
  st.ctx = ctx;
  host.classList.add("pjm");
  host.innerHTML = '<div class="pj-empty">Loading bills…</div>';
  host.addEventListener("click", function (e) {
    const b = e.target && e.target.closest ? e.target.closest("#pyReload") : null;
    if (b) load();
  });
  return load();
}

/** Reads it again ("Try again"). */
export function read() { return load(); }

export function reload() {
  if (!host) return;
  clearTimeout(timer);
  timer = setTimeout(function () { readAnew(host, !st.read, load); }, 400);
}

/** Is this a payment of a bill shown here (project.js: one deleted for good tells its number alone)? */
export function shows(table, id) {
  return table === "payments" && (reads.busy() || st.rows.some(function (b) { return (b.payments || []).some(function (p) { return String(p.id) === String(id); }); }));
}

async function load() {
  if (!host) return;
  const my = reads.next();
  try {
    // a page that was open before v13 was published, with Expenses opened in it, still holds the ledger.js without projectBills
    const got = repo.projectBills ? await repo.projectBills(st.ctx.pid) : (await repo.projectPayments(st.ctx.pid)).bills;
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
  const ctx = st.ctx;
  const bills = got.map((b) => decorateBill(b, today)).sort(billOrder);
  const bt = billTotals(bills);
  const canApprove = approver(ctx.me);

  const summary = '<div class="pjm-sum">' +
    "<div><span>Billed to us</span><b>" + esc(money(bt.billed)) + "</b><small>" + bt.count + " bill" + (bt.count === 1 ? "" : "s") + "</small></div>" +
    "<div><span>Paid out</span><b>" + esc(money(bt.paid)) + "</b></div>" +
    '<div class="' + (bt.overdue ? "warn" : "") + '"><span>Still owed</span><b>' + esc(money(bt.owed)) + "</b>" + (bt.overdue ? "<small>some overdue</small>" : "<small>approved, not paid</small>") + "</div>" +
    '<div class="' + (bt.waitingCount ? "warn" : "") + '"><span>Waiting approval</span><b>' + esc(money(bt.waiting)) + "</b><small>" + bt.waitingCount + " bill" + (bt.waitingCount === 1 ? "" : "s") + "</small></div>" +
    "</div>";

  let billRows = "";
  bills.forEach((b) => {
    const open = b.voided ? "" : '<a href="bill.html?id=' + encodeURIComponent(b.id) + '">' + (canApprove && !b.approved ? "Review…" : "Open") + "</a>";
    billRows += "<tr>" +
      "<td><b>" + esc(b.vendor) + "</b>" + (b.number ? ' <span class="pj-sub" style="display:inline">' + esc(b.number) + "</span>" : "") +
        (b.kind ? ' <span class="lg-kind">' + esc(b.kind) + "</span>" : "") +
        (b.description ? '<span class="vd">' + esc(b.description) + "</span>" : "") + "</td>" +
      '<td class="dt">' + esc(b.invoiceDate ? fmtDay(b.invoiceDate) : "") + (b.dueDate ? '<span class="vd">due ' + esc(fmtDay(b.dueDate)) + "</span>" : "") + "</td>" +
      "<td>" + chip(b.stateText, b.tone) + (b.payMethod && b.approved ? '<span class="vd">' + esc(PAY_METHOD_LABELS[b.payMethod] || b.payMethod) + "</span>" : "") + "</td>" +
      '<td class="num">' + esc(money(b.amount)) + "</td>" +
      '<td class="num">' + (b.approved ? esc(money(b.approvedAmount)) : "—") + "</td>" +
      '<td class="num">' + (b.paid ? esc(money(b.paid)) : "") + "</td>" +
      '<td class="num">' + (b.owed ? "<b>" + esc(money(b.owed)) + "</b>" : "") + "</td>" +
      "<td>" + open + "</td></tr>";
    b.payments.forEach((p) => {
      const told = toldText(p, fmtDay);
      // a voided payment (the check register's Void): listed as void with its reason, no amount, counted nowhere
      billRows += '<tr class="pay"><td colspan="3">' + esc(paymentText(p, fmtDay)) +
        (p.payee ? " · to " + esc(p.payee) : "") + (p.memo ? " · memo “" + esc(p.memo) + "”" : "") +
        (p.voided ? '<span class="vd">' + esc("Void" + (p.void_reason ? " · " + p.void_reason : "")) + "</span>"
          : pickupPayment(p) ? '<span class="vd">' + esc(told || "Not told it is ready yet") + "</span>" : "") +
        '</td><td class="num" colspan="3">' + (p.voided ? chip("Void", "muted") : esc(money(p.amount))) + "</td><td></td><td></td></tr>";
    });
  });
  const billsHtml = '<div class="pjm-h"><h3>Money out — vendor bills</h3><span class="pj-sub">' +
    (canApprove ? "You may approve: a bill is approved on its own page, with how it will be paid." :
      "Bills are approved by an admin, or a manager with the approve switch.") + " Payments are recorded on " +
    '<a href="accounting.html">The Books</a>.</span></div>' +
    (bills.length ? '<div class="pj-tblwrap"><table class="pj-tbl pjm-tbl"><thead><tr><th>Vendor · invoice</th><th>Date</th><th>State</th>' +
      '<th class="num">Amount</th><th class="num">Approved</th><th class="num">Paid</th><th class="num">Owed</th><th></th></tr></thead><tbody>' +
      billRows + '<tr class="grand"><td colspan="3">TOTALS (void bills count for nothing)</td><td class="num">' + esc(money(bt.billed)) +
      '</td><td></td><td class="num">' + esc(money(bt.paid)) + '</td><td class="num">' + esc(money(bt.owed)) + "</td><td></td></tr></tbody></table></div>"
      : '<div class="pj-empty">No vendor bills for this project.</div>');

  host.innerHTML = '<div class="pj-bar"><button class="pj-btn pj-btn-sm" id="pyReload" type="button" title="Read again">↻</button>' +
    '<span class="pj-sub" style="margin:0">Read only here: the database caps every payment at the approved amount and checks how it is paid.</span></div>' +
    summary + billsHtml;
}
