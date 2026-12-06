// report-html.js — the printable reports.
//
// THE ONE RULE THAT SHAPES ALL OF THIS: a subtotal is never a single number.
//
// A group holds square feet, linear feet and each, and adding them together
// produces a figure that looks like a quantity and is not one. So every total
// line is a list, one entry per unit, biggest first:
//
//     Subtotal Framing:   1,240 LF   ·   86 EA   ·   $18,432.50
//
// The money is the only thing that legitimately sums across units, and it is
// shown only when costs are switched on.

import { notesWithPurpose } from '../core/measure.js';
import { pyMoney, pyQty, pyRound } from '../core/pyformat.js';
import {
  countWords, boxPriceWords, jobBoxMoney, jobBoxSaid, poolKey, pooledNamesWords, apartWords,
  apartSentences, pyFloatSum,
} from '../core/framing-lines.js';

const CT_ORDER = { labor: 0, material: 1 };

/**
 * Two texts compared as Python compares them (sorted(), <): by each letter's
 * code point, nothing else -- never by the browser's language rules, which
 * put 'écrou' beside 'ecrou' where the desktop puts it after 'Zinc strap'.
 */
export function pyStrCmp(a, b) {
  const x = String(a);
  const y = String(b);
  if (x === y) return 0;
  const n = Math.min(x.length, y.length);
  for (let i = 0; i < n; i++) {
    const cx = x.codePointAt(i);
    const cy = y.codePointAt(i);
    if (cx !== cy) return cx < cy ? -1 : 1;
    if (cx > 0xffff) i += 1;
  }
  return x.length < y.length ? -1 : 1;
}

/**
 * A row's name as the desktop prints it (_collect): trimmed, and a row with
 * no name says what it is -- '(material)' for an item's line (under its item
 * or on a row of its own), '(unnamed)' for an item.
 */
export function rowName(e) {
  return String((e && e.name) || '').trim()
    || (e && (e.kind === 'material' || e.standaloneMat) ? '(material)' : '(unnamed)');
}

/** A row's name as the desktop sorts it (_collect's name, lower-cased). */
function rowSortName(e) {
  return rowName(e).toLowerCase();
}

export const PRINT_CSS = `
<style>
 .rpt { font: 12px/1.5 'Segoe UI', system-ui, sans-serif; color:#111; }
 .rpt h1 { font-size:19px; margin:0 0 2px; }
 .rpt .sub { color:#666; font-size:12px; margin:0 0 2px; }
 .rpt .meta { color:#666; font-size:11px; margin:0 0 14px; }
 .rpt table { width:100%; border-collapse:collapse; }
 .rpt th { text-align:left; font-size:10.5px; text-transform:uppercase;
           letter-spacing:.4px; color:#fff; background:#1f3864; padding:5px 7px; }
 .rpt td { padding:4px 7px; border-bottom:1px solid #e6e6e6; vertical-align:top; }
 .rpt td.n, .rpt th.n { text-align:right; white-space:nowrap;
                        font-variant-numeric:tabular-nums; }
 .rpt tr.band td { font-weight:700; padding:5px 7px; }
 .rpt tr.labor td { background:#5a4410; color:#f5c97a; }
 .rpt tr.material td { background:#173a5e; color:#7ab8f5; }
 .rpt tr.floor td { background:#005580; color:#fff; }
 .rpt tr.cat td { background:#2d5a27; color:#fff; }
 .rpt tr.sub td { background:#3d3d00; color:#fff; }
 .rpt tr.sub2 td { background:#eef1f6; text-align:right; font-size:10.5px;
                   font-style:italic; color:#334; }
 .rpt tr.sub1 td { background:#dde4ee; text-align:right; font-weight:700;
                   color:#1d3a5f; }
 .rpt tr.sect td { text-align:right; font-weight:700; color:#fff; }
 .rpt tr.sect.labor td { background:#5a4410; color:#fff; }
 .rpt tr.sect.material td { background:#1f3864; color:#fff; }
 .rpt tr.grand td { background:#1f3864; color:#fff; font-weight:700; }
 .rpt tr.mat td { color:#555; }
 .rpt tr.mat td:first-child { padding-left:26px; }
 .rpt .note { color:#666; font-size:11px; }
 .rpt .dim { color:#8a8a8a; font-size:10.5px; }
 .rpt .warn { color:#a33; font-weight:600; }
 @media print { .rpt tr { page-break-inside: avoid; } .rpt thead { display: table-header-group; } }
</style>`;

/**
 * Text as HTML, for an element's text OR an attribute's value: quotes too, so
 * nothing a file carries can close an attribute and start markup of its own.
 * The reports go into the page by innerHTML (and into the print window by
 * document.write), and inside the portal that page is on the portal's site.
 */
export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * The class a cost type's rows are drawn with: one of two words, never the
 * file's own text (a measurement's cost_type is whatever its file says).
 */
export function costClass(ct) {
  return ct === 'labor' ? 'labor' : 'material';
}

/** The desktop report's money: f"${x:,.2f}" -- half to even, as Python rounds ($0.125 is $0.12). */
export function money(v) {
  return pyMoney(v);
}

/**
 * A line's or a Quantity Summary row's money cell (desktop _money_cell,
 * 3.11): "$1,234.50", "$-250.00", '' for none. A credit that rounds to
 * nothing reads "$0.00", the way a price under half a cent always has,
 * never "$-0.00". The same digits as money(v) for any other amount.
 */
export function moneyCell(v) {
  const n = Number(v) || 0;
  if (!n) return '';
  return money(pyRound(n, 2) + 0);
}

/** 1234.5 → "1,234.5"; trailing zeros dropped; 0 → "0". */
export function fmtQty(q) {
  // the desktop's ReportCenterDialog._fmt_qty, its rounding too
  return pyQty(q);
}

/**
 * The counted nail and screw lines a total over `entries` holds (desktop
 * ReportCenterDialog._counted_in): a counted line standing on its own row,
 * and -- when the report lists each item's materials under it (`mats`) --
 * the counted lines inside the items.
 */
export function countedIn(entries, mats = false) {
  const out = [];
  for (const e of entries) {
    if (e.boxOf) { out.push(e); continue; }
    if (mats && !e.standaloneMat) for (const a of e.materials || []) if (a.boxOf) out.push(a);
  }
  return out;
}

/**
 * "1,240 LF   ·   86 EA" — one entry per unit, biggest first.
 *
 * This is the ONLY way a group of mixed items is totalled. Summing square feet
 * into linear feet gives a number that reads like a quantity and means nothing.
 *
 * Nails and screws COUNTED on their items (`boxOf`, desktop round 4) are
 * never added into the EA (desktop ReportCenterDialog._unit_totals): a
 * subtotal says how many were counted, and a section's total (`boxed`) buys
 * them as the job's boxes -- the same boxes the Quantity Summary prints.
 * `mats`: the report lists each item's materials under it (the Estimate
 * Summary), so the counted lines inside the items count too. `boxLines`: on
 * a section's total, the counted lines whose boxes are charged in THAT
 * section; lines here charged in another (`awayTo`) are said, not boxed
 * twice. `boxGroups` (the web's GRAND TOTAL): the sections' sets of boxes,
 * each pooled on its own, as each section total pooled it.
 */
export function unitTotals(entries, boxed = false, mats = false, boxLines = null, awayTo = '',
  boxGroups = null, plan = null) {
  const tot = {};
  const here = countedIn(entries, mats);
  // the job's boxes are shared only where the price matches (desktop
  // 3.10): the box price, the nail and the cost type go with every line
  let counted = here.map(poolEntry);
  let away = [];
  if (boxed && boxLines) {
    away = here.filter(a => !boxLines.includes(a));
    counted = boxLines.map(poolEntry);
  }
  for (const e of entries) {
    if (e.boxOf) continue;
    const u = e.unit || '';
    if (!u) continue;
    tot[u] = (tot[u] || 0) + (Number(e.qty) || 0);
  }
  let tail = '';
  if (counted.length && boxed) {
    // `plan`: the job's (jobPoolPlan), as every report boxes them
    for (const grp of boxGroups ? boxGroups.map(g => g.map(poolEntry)) : [counted]) {
      for (const r of jobBoxMoney(grp, plan)) tot.BOX = (tot.BOX || 0) + r.boxes;
    }
  } else if (counted.length) {
    tail = `${countWords(counted.reduce((n, c) => n + c[2], 0))} nails & screws counted`;
  }
  if (away.length) {
    tail = `${countWords(away.reduce((n, a) => n + (Number(a.qty) || 0), 0))} nails & `
      + `screws counted, boxed in the ${awayTo} total`;
  }
  let s = Object.entries(tot)
    .sort((a, b) => b[1] - a[1])
    .map(([u, v]) => `${fmtQty(v)} ${u}`)
    .join('   ·   ');
  if (tail) s = s ? `${s}   ·   ${tail}` : tail;
  return s;
}

/**
 * The Rate cell (desktop _rate_text): '$12.50', or on a counted nail or
 * screw line the price of ONE BOX, '$45.00 per box of 2,500' -- its Total
 * is its count's share of a box.
 */
export function rateText(e) {
  if (e.boxOf && e.boxPrice) return boxPriceWords(e.boxPrice, e.boxOf);
  // a rate that rounds to nothing reads $0.00, never "$-0.00" (desktop
  // _rate_text, 3.11 review); the same digits otherwise
  return money(pyRound(Number(e.rate) || 0, 2) + 0);
}

/** A row's name as the desktop's rows carry it: '(material)' for none. */
export function poolName(a) {
  return String((a && a.name) || '').trim() || '(material)';
}

/**
 * A counted row as the job's boxes read it (the desktop rows' box tuple):
 * [name, box size, count, box price, its own money, nail, cost type].
 */
export function poolEntry(a) {
  return [poolName(a), a.boxOf, Number(a.qty) || 0, a.boxPrice || 0, a.cost || 0, a.nail || '',
    a.poolCt === undefined ? 'material' : a.poolCt];
}

/** desktop _job_box_money of counted report entries, with the job's plan. */
export function boxesMoney(lines, plan = null) {
  return lines.length ? jobBoxMoney(lines.map(poolEntry), plan) : [];
}

/** The key an older item's own box line is said under (desktop _pool_key):
 *  the nail it is, else its name. */
function olderKey(e) {
  return poolKey(poolName(e), e.nail);
}

/**
 * A counted nail or screw line's Notes words on the workbook's Takeoff and
 * Materials sheets, as the All Items sheet and the CSV say them: its Unit
 * Cost cell is the price of ONE nail, so the box price is said here ('' on
 * any other line).
 */
export function countedPriceNote(e) {
  if (!e.boxOf || !e.boxPrice) return e.notes || '';
  return `${e.notes ? `${e.notes}; ` : ''}priced ${boxPriceWords(e.boxPrice, e.boxOf)}: `
    + 'the unit cost is per piece and the total is this '
    + "item's share of a box (the job buys whole boxes)";
}

/**
 * The workbook's own whole boxes (its Takeoff and Materials sheets): the
 * counted nail and screw lines of `items` boxed as the Estimate Summary's
 * GRAND TOTAL boxes them (each section's lines pooled on their own, charged
 * whole at the box price), less what the lines themselves carry -- the money
 * a sheet's total is short of the Estimate's by -- and the Estimate's
 * sentences saying why (one per section that charges boxes, LABOR first).
 * null when no line is charged by the box and none is priced below zero.
 *
 * Joined in one cell, the sentences say each nail's older box lines once
 * (they are the job's, not a section's: said twice they read as twice as
 * many boxes), and when two sections each name the other part of their
 * boxes, a last sentence names the row's own money -- each section's part
 * is rounded to the cent on its own, so the two can add up to a cent more
 * or less than the row. Counted lines priced below zero beside priced boxes
 * are a part of the row too: the boxes leave their money out, so the row
 * takes it back out of the lines above, and the last sentence says so
 * (3.11 review, second pass).
 */
export function wholeBoxRest(items, plan = null) {
  const sections = ['labor', 'material'].filter(c => items.some(r => r.costType === c));
  const home = { labor: [], material: [] };
  const olderBoxes = {};
  for (const r of items) {
    for (const a of countedIn([r], true)) {
      const own = a.costType || 'material';
      home[sections.includes(own) ? own : r.costType].push(a);
    }
    for (const e of r.standaloneMat ? [r] : [r, ...(r.materials || [])]) {
      if (String(e.unit || '').trim().toUpperCase() === 'BOX' && !e.boxOf) {
        const k = olderKey(e);
        olderBoxes[k] = (olderBoxes[k] || 0) + (Number(e.qty) || 0);
      }
    }
  }
  // each section's boxes on their own, as the Estimate's section totals
  // charge them (LABOR first, as its sections print), added up as its GRAND
  // TOTAL adds them -- with Python's sum(), as the desktop adds them
  const bySection = ['labor', 'material'].map(c => boxesMoney(home[c], plan));
  const whole = bySection.reduce((n, recs) => n + pyFloatSum(recs.map(x => x.money)), 0);
  const share = pyFloatSum(countedIn(items, true).map(a => a.cost || 0));
  // ...written whenever the lines' own money is not the boxes': boxes that
  // cost something, or counted lines priced below zero whose boxes cost
  // nothing (3.11 review: their -$2.40 was added into the GRAND TOTAL with no
  // row taking it back out, so the workbook said $-2.40 where the Estimate
  // charges nothing)
  if (!(whole > 0) && !(pyRound(share, 2) < 0)) return null;
  // ...and the Estimate's sentence under each section's total, one after
  // the other: one sentence over both sections would set a name's LABOR
  // boxes beside its MATERIAL boxes, which no report does. (Its clauses on
  // money under the other section's items are left out: the workbook has
  // no section totals for them to name.)
  const saidOlder = new Set();
  const parts = [];
  const others = [];
  const backs = [];
  for (const [i, recs] of bySection.entries()) {
    const older = {};
    for (const [k, n] of Object.entries(olderBoxes)) if (!saidOlder.has(k)) older[k] = n;
    // (its counted lines priced below zero said apart, as the Estimate says them)
    const credit = pyFloatSum(home[['labor', 'material'][i]].map(a => a.cost || 0).filter(c => c < 0));
    const s = jobBoxSaid(recs, 0, '', older, credit);
    if (!s) continue;
    parts.push(s);
    // the keys jobBoxSaid named the older boxes under (its own rule)
    for (const r of recs) saidOlder.add(r.older_key || poolKey(r.name, null));
    // ...and the other part of its boxes, as it said it -- and, beside
    // priced boxes, the money of its lines priced below zero, which the
    // boxes leave out, taken back out of the lines above (a section whose
    // boxes cost nothing: that money is the whole of its part)
    const sMoney = pyFloatSum(recs.map(r => r.money));
    const sShare = pyFloatSum(recs.map(r => r.share));
    const cr = Math.min(0, credit);
    const rest = pyRound(sMoney - (sMoney > 0 && cr ? sShare - cr : sShare), 2);
    if (rest > 0.004) others.push(rest);
    const back = sMoney > 0 ? pyRound(-cr, 2) : 0;
    if (back > 0.004) backs.push(back);
  }
  const rowMoney = whole - share;
  if (others.length + backs.length > 1) {
    const row = pyRound(rowMoney, 2);
    const all = [...others, ...backs];
    const apart = Math.abs(pyFloatSum(all) - row) > 0.004;
    const n = ['', '', 'two', 'three', 'four'][all.length];
    parts.push(`This row is the ${n} together, ${money(row)}`
      + (backs.length ? `: ${[...others.map(money), ...backs.map(b => `${money(b)} that takes the `
        + `${money(-b)} on the lines priced below zero back out`)].join(', and ')}` : '')
      + (apart ? ` (each part above is rounded to the cent on its own, so the ${n} add up to `
        + `${money(pyFloatSum(all))})` : '') + '.');
  }
  return { money: rowMoney, said: parts.join(' ') };
}

/**
 * The total string for a set of entries: the per-unit list, and the money if
 * costs are on. Associated-material cost counts only when materials are shown,
 * because that is the number the reader can see being added up. `box` (a
 * section's total, desktop 3.09): { lines, money, awayTo, groups } -- the
 * counted lines whose boxes are charged here, and their whole boxes' money,
 * charged IN PLACE of the items' shares of them; a subtotal keeps the shares.
 */
export function totalString(entries, { costs, materials }, boxed = false, box = null, printed = null) {
  let s = unitTotals(entries, boxed, !!materials, box ? box.lines : null, box ? box.awayTo : '',
    box ? box.groups || null : null, box ? box.plan || null : null);
  if (costs) {
    // `printed`: the money already decided (the GRAND TOTAL's: its sections
    // as printed, added up -- sectionsAddedUp)
    const mv = printed === null ? totalMoney(entries, { materials }, boxed, box) : printed;
    // a credit shows, "$-250.00" (the estimator's decision 2026-12-05, "show
    // the credit everywhere"); a total of exactly zero prints no money
    if (moneyShows(mv)) s += `${s ? '   ·   ' : ''}${money(mv)}`;
  }
  return s || '—';
}

/**
 * Whether a report TOTAL prints its money (desktop _money_shows, 3.11):
 * whenever it is not zero to the cent. A material line priced below zero is
 * a credit, and a subtotal, a section total, the GRAND TOTAL or a workbook
 * total it brings below zero prints it, "$-250.00", the way a line always
 * has (the estimator's decision 2026-12-05, "show the credit everywhere").
 * Until then a total of zero OR LESS printed no money. A total of exactly
 * zero -- nothing priced, or prices that cancel to the cent -- prints none,
 * never "$0.00" or "$-0.00". (An ITEM priced below zero is still no price:
 * measure.js rateForReport.)
 */
export function moneyShows(v) {
  return pyRound(Number(v) || 0, 2) !== 0;
}

/**
 * Whether a line or a Quantity Summary row carries money, for the Rate and
 * Total columns (desktop _carries_money, 3.11): anything not zero, a credit
 * too -- a report whose only money is a credit gets its columns. Float noise
 * from adding lines that cancel is not money.
 */
export function carriesMoney(v) {
  // above zero, as always; a credit of a cent or more. A credit that rounds
  // to nothing (-$0.004, or float noise from lines that cancel) brings no
  // columns: they would hold only "$0.00" (desktop 3.11 review)
  const n = Number(v) || 0;
  return n > 0 || pyRound(n, 2) < 0;
}

/**
 * The GRAND TOTAL's money: the section totals as printed, added up (the
 * estimator's decision 2026-12-05: the page adds up as printed). Each
 * section's money is rounded to the cent as its TOTAL prints it -- a section
 * of exactly zero prints none and adds nothing -- so $10.01 and $-5.00 above
 * it make $5.01 here, never the $5.00 the raw lines round to.
 * `sections`: the money each section comes to, before it is printed.
 */
export function sectionsAddedUp(sections) {
  return pyRound(pyFloatSum(sections.map(v => (moneyShows(v) ? pyRound(v, 2) : 0))), 2) + 0;
}

/**
 * Where each counted nail and screw line of a report is boxed (desktop
 * _grouped_html's box_home, 3.09): in the section of the line's own cost
 * type (a nail is MATERIAL), or where it sits when the report has no such
 * section -- in the rows' own order, as the desktop fills box_home before
 * it sorts (a sentence listing the box prices of one nail names them in
 * that order). `incMats`: the report lists each item's lines under it.
 */
export function boxHomeOf(items, incMats) {
  const sections = ['labor', 'material'].filter(c => items.some(r => r.costType === c));
  const boxHome = { labor: [], material: [] };
  for (const r of items) {
    for (const a of countedIn([r], incMats)) {
      const own = a.costType || 'material';
      boxHome[sections.includes(own) ? own : r.costType].push(a);
    }
  }
  return { sections, boxHome };
}

/** The GRAND TOTAL's boxes: each section's boxed on its own, added up. */
export function grandBoxOf(boxHome, plan = null) {
  const sectMoney = c => pyFloatSum(boxesMoney(boxHome[c], plan).map(r => r.money));
  return {
    lines: [...boxHome.labor, ...boxHome.material],
    groups: [boxHome.labor, boxHome.material].filter(g => g.length),
    money: sectMoney('labor') + sectMoney('material'),
    awayTo: '',
    plan,
  };
}

/**
 * The money of the Estimate Summary's GRAND TOTAL over report entries
 * (collectItems' shape, every line counted): its LABOR and MATERIAL TOTALs
 * as they print, added up (sectionsAddedUp) -- each item and line, a
 * counted nail or screw line's share of a box replaced by the whole boxes
 * at the box price, pooled as the job's plan pools them. The Items list's
 * footer says this money, so the footer and the Estimate agree.
 */
export function grandMoney(items, plan = null) {
  const { boxHome } = boxHomeOf(items, true);
  return sectionsAddedUp(['labor', 'material']
    .map(c => items.filter(e => costClass(e.costType) === c))
    .filter(sect => sect.length)
    .map(sect => {
      const c = costClass(sect[0].costType);
      return totalMoney(sect, { materials: true }, true,
        { lines: boxHome[c], money: pyFloatSum(boxesMoney(boxHome[c], plan).map(r => r.money)) });
    }));
}

/**
 * The money a total over `entries` comes to, before it is printed (a total
 * of exactly zero prints none: moneyShows): totalString's, the same arguments.
 */
export function totalMoney(entries, { materials }, boxed = false, box = null) {
  // (Python's sum(), as the desktop adds them)
  let mv = pyFloatSum(entries.map(e => e.cost || 0));
  if (materials) mv += pyFloatSum(entries.flatMap(e => (e.materials || []).map(m => m.cost || 0)));
  if (boxed && box) {
    mv -= pyFloatSum(countedIn(entries, !!materials).map(a => a.cost || 0));
    mv += box.money;
  }
  return mv;
}

/**
 * A report's letterhead. `takeoffName` (a job of several takeoffs, desktop
 * 3.08): the takeoff the report is of, the FIRST piece of the meta line, as
 * the desktop's filter line leads "Takeoff: Deck   ·   ..." -- null in a job
 * with Main alone, whose header is as it always was. The <p class="meta">
 * stays: the Report Center hangs its versions line after it.
 */
export function docHeader(md, title, subtitle, takeoffName = null) {
  const pieces = [md.internal_id_number, md.client_name, md.project_address]
    .filter(Boolean).join('   ·   ');
  const meta = [
    takeoffName ? `Takeoff: ${takeoffName}` : '',
    md.estimator_name ? `Estimator: ${md.estimator_name}` : '',
    md.bid_date ? `Bid date: ${md.bid_date}` : '',
    `Printed ${new Date().toLocaleDateString('en-US')}`,
  ].filter(Boolean).join('   ·   ');
  return `${PRINT_CSS}<div class="rpt">
    <h1>${esc(md.project_name || '(Untitled project)')}</h1>
    ${pieces ? `<p class="sub">${esc(pieces)}</p>` : ''}
    <p class="sub"><strong>${esc(title)}</strong>${subtitle ? ` — ${esc(subtitle)}` : ''}</p>
    <p class="meta">${esc(meta)}</p>`;
}

/**
 * The engine behind Estimate Summary, Material Takeoff and Labor Estimate.
 *
 * Bands run cost type → g1 → g2, where g1/g2 are Floor then Trade, or Trade
 * then Floor. A blank floor or trade is a group of its own, as on the
 * desktop (_grouped_html's g1_lbl/g2_lbl): its band reads "(No Floor Level)"
 * or "(Uncategorized)", and it has its subtotal and total like any other --
 * "Total (No Floor Level): ...", "Subtotal (Uncategorized): ...". Until v36
 * a blank level printed no band and no total, so those items' money was in
 * the section total but in no floor's.
 */
export function groupedHtml(items, options) {
  // The money columns, and money in any total, only when the costs are
  // asked for AND something on the report carries money (desktop
  // _grouped_html's inc_costs, 3.11): a credit too -- a report whose only
  // money is a credit line gets its Rate and Total columns and its totals.
  // (An item's lines count whether or not they are listed under it.)
  const priced = e => carriesMoney(e.cost);
  options = {
    ...options,
    costs: !!options.costs && items.some(e => priced(e) || (e.materials || []).some(priced)),
  };
  const byFloorFirst = options.groupBy !== 'tf';
  const g1 = e => (byFloorFirst ? e.floor : e.category) || '';
  const g2 = e => (byFloorFirst ? e.category : e.floor) || '';
  const g1Label = byFloorFirst ? 'Floor' : 'Trade';
  const g2Label = byFloorFirst ? 'Trade' : 'Floor';
  // a blank level's own words (desktop g1_lbl / g2_lbl)
  const BLANK = { Floor: '(No Floor Level)', Trade: '(Uncategorized)' };

  // desktop _grouped_html's order: cost type, the two groups, the Sub-group,
  // then the row's name in small letters -- compared as Python compares
  // text, letter by letter by its number ('Zinc strap' before 'écrou')
  const sorted = items.slice().sort((a, b) => {
    const ka = [CT_ORDER[a.costType] ?? 1, g1(a), g2(a), a.sub || '', rowSortName(a)];
    const kb = [CT_ORDER[b.costType] ?? 1, g1(b), g2(b), b.sub || '', rowSortName(b)];
    for (let i = 0; i < ka.length; i++) {
      const c = typeof ka[i] === 'string' ? pyStrCmp(ka[i], kb[i]) : ka[i] - kb[i];
      if (c) return c;
    }
    return 0;
  });

  const cols = ['Item', 'Qty', 'Unit'];
  if (options.sheets) cols.push('Sheet');
  if (options.costs) cols.push('Unit Cost', 'Total');
  if (options.notes) cols.push('Notes');
  const nCols = cols.length;
  const numCol = i => i === 1 || (options.costs && cols[i] && /Cost|Total/.test(cols[i]));

  const out = [`<table><thead><tr>${cols.map((c, i) =>
    `<th${numCol(i) ? ' class="n"' : ''}>${esc(c)}</th>`).join('')}</tr></thead><tbody>`];

  const span = (cls, html) => out.push(`<tr class="${cls}"><td colspan="${nCols}">${html}</td></tr>`);

  // ksub: the Sub-group band printed last under the current trade (or floor)
  let ct = null, k1 = null, k2 = null, ksub = null;
  let sectAcc = [], acc1 = [], acc2 = [];
  // each section's money as its TOTAL comes to it, for the GRAND TOTAL
  const sectMoney = [];
  const opts = { costs: options.costs, materials: options.materials };
  const incMats = !!options.materials;

  // The counted nail and screw lines on this report share ONE set of boxes,
  // charged once (desktop _grouped_html, 3.09): in the section of the line's
  // own cost type (a nail is MATERIAL), or where it sits when the report has
  // no such section -- pooled per section, a labor item's nails were boxed
  // in the LABOR total AND the MATERIAL total.
  const { boxHome } = boxHomeOf(items, incMats);
  // ...and the box lines of items that buy their own whole boxes (framed
  // before the count), by product, to say beside the counted boxes
  const olderBoxes = {};
  for (const r of items) {
    for (const e of (r.standaloneMat || !incMats) ? [r] : [r, ...(r.materials || [])]) {
      if (String(e.unit || '').trim().toUpperCase() === 'BOX' && !e.boxOf) {
        // by the nail it is (desktop 3.10), as the counted boxes are
        const k = olderKey(e);
        olderBoxes[k] = (olderBoxes[k] || 0) + (Number(e.qty) || 0);
      }
    }
  }
  // which names of one nail share boxes: the job's decision (desktop 3.10
  // _job_pool_plan), the same on every report and under every filter
  const plan = options.plan || null;
  const SECT = { labor: 'LABOR', material: 'MATERIAL' };
  const otherOf = c => (c === 'labor' ? 'material' : 'labor');
  const boxOf = c => ({ lines: boxHome[c], money: pyFloatSum(boxesMoney(boxHome[c], plan).map(r => r.money)),
    awayTo: SECT[otherOf(c)], plan });

  const flush2 = () => {
    if (options.subtotals && acc2.length) {
      span('sub2', `<i>Subtotal ${esc(k2 || BLANK[g2Label])}: &nbsp;${esc(totalString(acc2, opts))}</i>`);
    }
    acc2 = [];
  };
  const flush1 = () => {
    flush2();
    if (options.subtotals && acc1.length) {
      span('sub1', `Total ${k1 ? `${esc(g1Label)} ${esc(k1)}` : esc(BLANK[g1Label])}: &nbsp;`
        + `${esc(totalString(acc1, opts))}`);
    }
    acc1 = [];
  };
  // desktop _grouped_html's sentence under a section's total
  const boxSentence = (ctv, sect) => {
    const home = boxHome[ctv];
    const sits = countedIn(sect, incMats);
    // (Python's sum(), as the desktop adds them: a running + can say a
    // cent more here than the share beside it in the same sentence). A
    // line priced below zero is said apart: its boxes are bought at no
    // price, so its money is charged nowhere -- netted in, it read as part
    // of the boxes' money (desktop 3.11 review, second pass)
    const away = pyFloatSum(home.filter(a => !sits.includes(a)).map(a => a.cost || 0).filter(c => c > 0));
    const credit = pyFloatSum(home.map(a => a.cost || 0).filter(c => c < 0));
    const other = otherOf(ctv);
    let said = jobBoxSaid(boxesMoney(home, plan), away, SECT[other], olderBoxes, credit);
    const goneOut = sits.filter(a => !home.includes(a)).map(a => a.cost || 0);
    let gone = pyFloatSum(goneOut.filter(c => c > 0));
    if (gone > 0.004) {
      said = `${said ? `${said} ` : ''}The ${money(gone)} that the counted nails and screws of these `
        + `items carry is charged in the ${SECT[other]} total, with `
        + 'the boxes, so this total is that much less than its items add up to.';
    }
    gone = pyFloatSum(goneOut.filter(c => c < 0));
    if (gone < -0.004) {
      // priced below zero (desktop 3.11 review): its boxes are bought in the
      // other total, where the money is not charged
      said = `${said ? `${said} ` : ''}The ${money(gone)} that the counted nails and screws of these `
        + `items carry goes to the ${SECT[other]} total, with `
        + `the boxes, so this total is ${money(-gone)} more than its items add up to.`;
    }
    return said;
  };
  const flushSection = () => {
    flush1();
    if (sectAcc.length && ct) {
      // The section total is always printed, subtotals switch or not: it is
      // the number the reader came for.
      const ctv = costClass(ct);
      sectMoney.push(totalMoney(sectAcc, opts, true, boxOf(ctv)));
      out.push(`<tr class="sect ${ctv}"><td colspan="${nCols}">` +
        `${ctv === 'labor' ? 'LABOR' : 'MATERIAL'} TOTAL: &nbsp;` +
        // a section's total: counted nails and screws as the report's
        // boxes, charged whole at the box price in place of the shares
        `${esc(totalString(sectAcc, opts, true, boxOf(ctv)))}</td></tr>`);
      const said = options.costs ? boxSentence(ctv, sectAcc) : '';
      // why the total is more than the items' subtotals add up to
      // (styled on the row itself: the stylesheet of a report with no
      // counted boxes stays as it was)
      if (said) {
        out.push(`<tr class="boxsaid"><td colspan="${nCols}" style="text-align:right;font-size:10.5px;`
          + `font-style:italic;color:#6a7480">${esc(said)}</td></tr>`);
      }
    }
    sectAcc = [];
  };

  for (const it of sorted) {
    if (it.costType !== ct) {
      flushSection();
      ct = it.costType;
      k1 = null; k2 = null;
      span(`band ${costClass(ct)}`, ct === 'labor' ? 'LABOR' : 'MATERIAL');
    }
    if (g1(it) !== k1) {
      flush1();
      k1 = g1(it); k2 = null;
      span('band floor', `&nbsp;&nbsp;${k1 ? `${esc(g1Label)}: ${esc(k1)}` : esc(BLANK[g1Label])}`);
    }
    if (g2(it) !== k2) {
      flush2();
      k2 = g2(it); ksub = null;
      span('band cat', `&nbsp;&nbsp;&nbsp;&nbsp;${k2 ? `${esc(g2Label)}: ${esc(k2)}` : esc(BLANK[g2Label])}`);
    }
    // a Sub-group band under the trade (or floor) band, as the desktop prints
    // it: each time the Sub-group changes, none for a row without one
    if ((it.sub || '') !== ksub) {
      ksub = it.sub || '';
      if (ksub) span('band sub', `&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;${esc(ksub)}`);
    }

    sectAcc.push(it); acc1.push(it); acc2.push(it);
    if (options.totalsOnly) continue;

    out.push(itemRow(it, options, cols, numCol));
    if (options.materials) {
      for (const m of it.materials) out.push(itemRow(m, options, cols, numCol, true));
    }
  }
  flushSection();

  if (!sorted.length) {
    return '<p style="color:#6a7480"><i>No matching items.</i></p></div>';
  }

  // The grand total is the whole selection, per unit, and the money -- and,
  // a job's total too, counted nails and screws as the job's boxes.
  // Each section's boxes, charged once: the sections' sets added up. Its
  // money is the section totals above it AS PRINTED added up, a credit too
  // (a section that comes to $-250.00 prints it: the page adds up as
  // printed, to the cent -- $10.01 and $-5.00 make $5.01, where the raw
  // lines, rounded once, made $5.00: 3.11 review).
  const grandBox = grandBoxOf(boxHome, plan);
  out.push(`<tr class="grand"><td colspan="${nCols}">GRAND TOTAL: &nbsp;` +
    `${esc(totalString(sorted, opts, true, grandBox, sectionsAddedUp(sectMoney)))}</td></tr>`);
  out.push('</tbody></table></div>');
  return out.join('');
}

function itemRow(e, options, cols, numCol, isMaterial = false) {
  const cells = [];
  let name = esc(rowName(e));
  if (e.detail) name += ` <span class="dim">${esc(e.detail)}</span>`;
  if (e.selfIntersects) {
    // A crossed outline reads as a small or zero area under the shoelace
    // formula. Flag it rather than quietly totalling a number nobody drew.
    name += ' <span class="warn">⚠ outline crosses itself</span>';
  }
  cells.push(name);
  cells.push(fmtQty(e.qty));
  cells.push(esc(e.unit || ''));
  if (options.sheets) cells.push(esc(e.sheet || ''));
  if (options.costs) {
    // a counted nail or screw line: the price of ONE BOX (desktop _rate_text)
    cells.push(e.rate ? esc(rateText(e)) : '');
    // (moneyCell: a credit that rounds to nothing reads $0.00, never $-0.00)
    cells.push(moneyCell(e.cost));
  }
  if (options.notes) cells.push(`<span class="note">${esc(e.notes || '')}</span>`);
  return `<tr class="${isMaterial ? 'mat' : ''}">${cells.map((c, i) =>
    `<td${numCol(i) ? ' class="n"' : ''}>${c}</td>`).join('')}</tr>`;
}

/**
 * Same-named quantities merged into one line each (desktop _rollup_html).
 *
 * Nails and screws COUNTED on their items (desktop round 4) are bought here
 * as boxes, once per section, by the one function every report uses
 * (jobBoxMoney, with the job's `plan`): lines of one name share their
 * boxes, and lines of different names when they are one nail at one box
 * price (desktop 3.10). One row per nail: its products (two when it is
 * priced differently) and an older item's own box line of that nail are
 * said on the same row.
 */
export function rollupHtml(items, options, plan = null) {
  const low = s => String(s || '').split(/\s+/).filter(Boolean).join(' ').toLowerCase();
  // Every item's lines are merged whatever the Materials tick says (desktop
  // _rollup_html walks r['mats'] always): a summary of the job's quantities
  // without the lines left out their labor and material money, and the
  // counted nails' boxes.
  const countedCt = new Map();
  for (const r of items) {
    for (const a of (r.boxOf ? [r] : []).concat(r.materials || [])) {
      if (!a.boxOf) continue;
      if (!countedCt.has(a.costType)) countedCt.set(a.costType, []);
      countedCt.get(a.costType).push(a);
    }
  }
  const recOf = new Map();         // (cost type, name, box size) -> its product
  const nailsHere = new Set();
  for (const [ct, lines] of countedCt) {
    for (const p of boxesMoney(lines, plan)) {
      nailsHere.add(`${ct}\x00${p.older_key}`);
      for (const at of (p.atoms && p.atoms.length ? p.atoms : [p])) {
        recOf.set(`${ct}\x00${low(at.name)}\x00${Number(at.per_box)}`, p);
      }
    }
  }
  const rec = a => recOf.get(`${a.costType}\x00${low(poolName(a))}\x00${Number(a.boxOf)}`);
  const boxKey = a => {
    if (a.boxOf) {
      const p = rec(a);
      return `N\x00${a.costType}\x00${p ? p.older_key : poolKey(poolName(a), a.nail)}`;
    }
    const k = poolKey(poolName(a), a.nail);
    if (String(a.unit || '').trim().toUpperCase() === 'BOX' && nailsHere.has(`${a.costType}\x00${k}`)) {
      return `N\x00${a.costType}\x00${k}`;
    }
    return null;
  };
  // by the name the row prints (desktop _rollup_html: _collect's name,
  // lower-cased): a line with no name is '(material)', an item '(unnamed)'
  const plainKey = a => `P\x00${a.costType}\x00${rowName(a).toLowerCase()}\x00${a.unit}`;
  // the names an older item's own box lines of a counted nail carry, and
  // how many boxes each name buys (desktop _older_name)
  const olderName = (e, name, qty) => {
    const ns = e.olderNames || (e.olderNames = []);
    const qs = e.olderQty || (e.olderQty = new Map());
    if (!name) return;
    const lk = String(name).trim().toLowerCase();
    if (ns.every(x => x.trim().toLowerCase() !== lk)) ns.push(String(name));
    qs.set(lk, (qs.get(lk) || 0) + (Number(qty) || 0));
  };
  const buckets = new Map();
  const bucket = (key, a, unit) => {
    let b = buckets.get(key);
    if (!b) {
      b = { costType: a.costType, name: rowName(a), unit, qty: 0, cost: 0, n: 0 };
      buckets.set(key, b);
    }
    return b;
  };
  for (const r of items) {
    // A counted material standing on its own row (a report filtered by
    // trade or floor that matches the line but not its item) is boxed the
    // same way as one inside its item's list.
    const outer = r.boxOf ? [r] : [];
    if (!outer.length) {
      const bk = boxKey(r);
      const b = bucket(bk || plainKey(r), r, r.unit);
      if (bk) olderName(b, rowName(r), r.qty);
      b.qty += Number(r.qty) || 0;
      b.cost += r.cost || 0;
      b.n += 1;
    }
    for (const a of outer.concat(r.materials || [])) {
      if (a.boxOf) {
        // a counted line's own money is its share of a box: the row charges
        // the job's WHOLE boxes at the box price instead (desktop 3.09)
        const b = bucket(boxKey(a), a, 'BOX');
        (b.counted || (b.counted = [])).push(poolEntry(a));
        const recs = b.recs || (b.recs = []);
        const p = rec(a);
        if (p && !recs.includes(p)) recs.push(p);
        b.n += 1;
        continue;
      }
      const bk = boxKey(a);
      const b = bucket(bk || plainKey(a), a, a.unit);
      if (bk) olderName(b, rowName(a), a.qty);
      b.qty += Number(a.qty) || 0;
      b.cost += a.cost || 0;
      b.n += 1;
    }
  }
  const list = [...buckets.values()];
  for (const b of list) {
    if (!b.counted) continue;
    const listed = b.qty;
    // the products boxed above, the section's own
    const pooled = b.recs && b.recs.length ? b.recs : jobBoxMoney(b.counted, plan);
    b.qty = listed + pooled.reduce((n, p) => n + p.boxes, 0);
    // the job's WHOLE boxes at the box price, beside what older items' own
    // box lines cost
    b.cost += pyFloatSum(pooled.map(p => p.money));
    let said = pooled.map(p => {
      // two products on one row (one nail priced differently): each says
      // whose boxes it is
      let w = `${pooled.length > 1 ? `“${p.name}”: ` : ''}${countWords(p.count)} counted, `
        + `boxes of ${countWords(p.per_box)}`;
      if (p.money > 0) {
        w += ` at ${money(p.price)} a box`
          + (p.prices.length > 1 ? ' (the average of their box prices)' : '')
          + `; the items' own lines carry ${money(p.share)} of it`;
      }
      const pw = pooledNamesWords(p);
      if (pw) w += `; ${pw}`;
      return w;
    }).join('; ');
    // ...and why lines of this nail are not in one set of boxes
    const ap = apartSentences(pooled);
    if (ap) said += `. ${ap.replace(/\.+$/, '')}`;
    if (listed) {
      // the row's own name, and every name the counted lines carry, need no
      // saying; another name on an older box line does
      const known = new Set([String(b.name).trim().toLowerCase()]);
      for (const p of pooled) {
        for (const nm of (p.names && p.names.length ? p.names : [p.name])) {
          known.add(String(nm || '').trim().toLowerCase());
        }
      }
      for (const [nm] of b.counted) known.add(String(nm || '').trim().toLowerCase());
      const other = (b.olderNames || []).filter(x => !known.has(x.trim().toLowerCase()));
      const oq = b.olderQty || new Map();
      const oQty = other.map(x => oq.get(x.trim().toLowerCase()) || 0);
      let under = '';
      if (other.length === 1 && Math.abs(oQty[0] - listed) < 1e-9) {
        // every older box is bought under that one name
        under = ` under the name “${other[0]}”`;
      } else if (other.length) {
        // each name says its own boxes
        under = ` (${other.slice(0, 3).map((x, i) => `${fmtQty(oQty[i])} under the name “${x}”`).join('; ')}`
          + (other.length > 3 ? `; ${other.length - 3} more name${other.length === 4 ? '' : 's'}` : '')
          + ')';
      }
      said = `${fmtQty(listed)} BOX bought by older items${under} + ${said}`;
    }
    b.said = said;
    delete b.counted;
    delete b.recs;
  }
  // the money column when anything carries money, a credit too (desktop
  // _rollup_html, 3.11: a credit-only summary gets its column)
  const showCost = options.costs && list.some(b => carriesMoney(b.cost));
  const nCols = showCost ? 5 : 4;
  const out = [`<table><thead><tr><th>Item</th><th class="n">Qty</th><th>Unit</th>` +
    `<th class="n">Lines</th>${showCost ? '<th class="n">Total</th>' : ''}</tr></thead><tbody>`];

  for (const ct of ['labor', 'material']) {
    // by name in small letters, as Python's sorted() orders them (desktop
    // _rollup_html): letter by letter by its number, not by language rules
    const sec = list.filter(b => b.costType === ct)
      .sort((a, b) => pyStrCmp(String(a.name).toLowerCase(), String(b.name).toLowerCase()));
    if (!sec.length) continue;
    out.push(`<tr class="band ${ct}"><td colspan="${nCols}">${ct === 'labor' ? 'LABOR' : 'MATERIAL'}</td></tr>`);
    for (const b of sec) {
      const said = b.said ? ` <span class="dim">(${esc(b.said)})</span>` : '';
      out.push(`<tr><td>${esc(b.name)}${said}</td><td class="n">${fmtQty(b.qty)}</td>` +
        `<td>${esc(b.unit)}</td><td class="n">${b.n}</td>` +
        (showCost ? `<td class="n">${moneyCell(b.cost)}</td>` : '') + '</tr>');
    }
    // The section's total is its money alone, and only when the costs are
    // shown (desktop _rollup_html): "MATERIAL TOTAL: $1,234.50". Its rows
    // are of every unit, so no sum of their quantities is a quantity; and
    // a section with no priced row says $0.00 when the other section is
    // priced. (Python's sum(), as the desktop adds the rows' money -- and
    // rounded as printed, as the desktop 3.11 rounds it: rows that cancel to
    // the cent read $0.00, never "$-0.00"; a credit reads "$-250.00".)
    if (showCost) {
      out.push(`<tr class="sect ${ct}"><td colspan="${nCols}">` +
        `${ct === 'labor' ? 'LABOR' : 'MATERIAL'} TOTAL: ${money(pyRound(pyFloatSum(sec.map(b => b.cost)), 2) + 0)}` +
        `</td></tr>`);
    }
  }
  out.push('</tbody></table></div>');
  return out.join('');
}

/** The window and door schedules. */
export function scheduleHtml(items, kind) {
  const pre = kind === 'window' ? 'win_' : 'door_';
  const noun = kind === 'window' ? 'windows' : 'doors';
  const recs = items.filter(i => i.type === kind)
    .sort((a, b) => (Number(a.src?.[pre + 'seq']) || 0) - (Number(b.src?.[pre + 'seq']) || 0));
  if (!recs.length) {
    return `<p style="color:#6a7480"><i>No ${noun} in this project.</i></p></div>`;
  }
  const out = [`<table><thead><tr><th>Pin #</th>` +
    `<th>${kind === 'window' ? 'Window' : 'Door'} No.</th>` +
    `<th>Width</th><th>Height</th><th>Sheet</th><th>Notes</th></tr></thead><tbody>`];
  let noSize = 0;
  for (const r of recs) {
    const s = r.src || {};
    const w = s[pre + 'width'] || '';
    const h = s[pre + 'height'] || '';
    if (!w && !h) noSize += 1;
    out.push(`<tr><td>${esc(s[pre + 'seq'] ?? '')}</td><td>${esc(s[pre + 'number'] || '')}</td>` +
      `<td>${esc(w)}</td><td>${esc(h)}</td><td>${esc(r.sheet)}</td>` +
      `<td class="note">${esc(r.notes || '')}</td></tr>`);
  }
  out.push(`<tr class="grand"><td colspan="6">GRAND TOTAL: ${recs.length} ${noun}` +
    (noSize ? `  (${noSize} without size yet)` : '') + '</td></tr>');
  out.push('</tbody></table></div>');
  return out.join('');
}

/**
 * The yard sheet: banded by floor and room, in FIRST-SEEN order rather than
 * sorted, so it reads in the order the estimator worked. `takeoffName` (a
 * job of several takeoffs): the takeoff it lists, after the project's name in
 * its title -- the desktop's band "Project - Deck"; null with Main alone.
 */
export function matListHtml(md, items, options, takeoffName = null, filtered = [], plan = null) {
  // The caller has already promoted every material to a row of its own, so
  // these ARE the lines — flattening again here would drop the parents that
  // carry no materials.
  // Nails and screws COUNTED on their items (desktop round 4) are not listed
  // room by room: the yard is asked for the job's boxes, once, in a band of
  // their own at the end (desktop _matlist_html).
  const counted = items.filter(l => l.boxOf);
  const lines = counted.length ? items.filter(l => !l.boxOf) : items;
  // floor -> room -> lines, each in the order first seen (desktop
  // _matlist_html's tree): a floor's rooms are printed together, under it,
  // whichever floor the lines between them are on. The room is the line's
  // TRADE alone -- a Sub-group does not make a room of its own, and a line
  // with no trade is "(Uncategorized)" whatever Sub-group it carries.
  const floors = new Map();
  for (const l of lines) {
    const fl = String(l.floor || '').trim();
    const rm = String(l.category || '').trim();
    if (!floors.has(fl)) floors.set(fl, new Map());
    const rooms = floors.get(fl);
    if (!rooms.has(rm)) rooms.set(rm, []);
    rooms.get(rm).push(l);
  }
  const groups = [];
  for (const [floor, rooms] of floors) {
    for (const [room, ls] of rooms) groups.push({ floor, room, lines: ls });
  }

  const co = [md.company_name, md.company_address, md.company_phone]
    .filter(Boolean).join('   ·   ');
  const out = [`${PRINT_CSS}<div class="rpt">`];
  if (co) out.push(`<p class="sub" style="font-weight:700">${esc(co)}</p>`);
  const h1 = md.project_name || 'Material List';
  out.push(`<h1>${esc(takeoffName ? `${h1} - ${takeoffName}` : h1)}</h1>`);
  out.push(`<p class="meta">${esc([md.project_address, md.internal_id_number]
    .filter(Boolean).join('   ·   '))}   ·   Printed ${new Date().toLocaleDateString('en-US')}</p>`);

  if (!groups.length && !counted.length) {
    out.push(`<p style="color:#6a7480"><i>${takeoffName ? `No matching items in ${esc(takeoffName)}.`
      : 'No matching items.'}</i></p></div>`);
    return out.join('');
  }

  for (const grp of groups) {
    // a blank floor or room is said, as the desktop's bands say it
    // (_matlist_html): "(No Floor Level)", "(Uncategorized)" -- never a
    // heading of the other alone, or 'General'
    const heading = `${grp.floor || '(No Floor Level)'}  —  ${grp.room || '(Uncategorized)'}`;
    out.push('<table style="margin-bottom:16px"><thead>' +
      `<tr><th colspan="5" style="background:#005580">${esc(heading)}</th></tr>` +
      '<tr><th>Item</th><th>Purpose</th><th class="n">Qty</th><th>Unit</th><th>Notes</th></tr>' +
      '</thead><tbody>');
    for (const l of grp.lines) {
      out.push(`<tr><td>${esc(rowName(l))}</td><td>${esc(l.purpose || '')}</td>` +
        `<td class="n">${fmtQty(l.qty)}</td><td>${esc(l.unit)}</td>` +
        `<td class="note">${esc((l.ownNotes ?? l.notes) || '')}</td></tr>`);
    }
    // no Subtotal row under a room: the desktop's list has none (the
    // estimator's decision 2026-12-05) -- a yard sheet adds nothing up
    out.push('</tbody></table>');
  }
  if (counted.length) {
    // the job's boxes as every report boxes them (jobBoxMoney, with the
    // job's plan: desktop 3.10)
    const pooled = jobBoxMoney(counted.map(poolEntry), plan);
    out.push('<table style="margin-bottom:16px"><thead>' +
      // A list filtered to one floor (or trade) boxes only the nails on
      // it: headed "whole job", one floor's nails read as the job's nail
      // order at the yard (desktop _matlist_html, 3.09)
      `<tr><th colspan="5" style="background:#005580">${esc(filtered.length
        ? `Nails and screws - ${filtered.join(', ')} only, not the whole job`
        : 'Nails and screws - whole job')}</th></tr>` +
      '<tr><th>Item</th><th>Purpose</th><th class="n">Qty</th><th>Unit</th><th>Notes</th></tr>' +
      '</thead><tbody>');
    for (const p of pooled) {
      let said = `${countWords(p.count)} counted on ${p.lines} line${p.lines !== 1 ? 's' : ''}, `
        + `boxes of ${countWords(p.per_box)}`;
      // lines of one nail under two names share their boxes at one price;
      // a line of the same nail kept out of them says why (desktop 3.10)
      const pw = pooledNamesWords(p);
      if (pw) said += `; ${pw}`;
      const aw = apartWords(p);
      if (aw) said += `; ${aw}`;
      out.push(`<tr><td>${esc(p.name)}</td><td>${esc(said)}</td>` +
        `<td class="n">${fmtQty(p.boxes)}</td><td>BOX</td><td class="note"></td></tr>`);
    }
    out.push('</tbody></table>');
  }
  out.push('</div>');
  return out.join('');
}

export { notesWithPurpose };
