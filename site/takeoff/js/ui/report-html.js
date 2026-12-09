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
import { classStrip } from '../core/classify.js';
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

/** str(v) of a stored value, as the desktop's _esc and f-strings print it:
 *  a null is None, true/false True/False. */
export function pyStrOf(v) {
  if (v === null) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  return v === undefined ? '' : String(v);
}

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
  // a Map, as the desktop's dict, keeps the order the units came in: a
  // plain object puts a unit of digits ('12', from a hand-edited item not
  // on a sheet) before every other, and equal totals then printed in
  // another order than the desktop's
  const tot = new Map();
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
    // a blank unit is a unit (desktop: tot[e["unit"]], any unit): an item
    // not on a sheet whose unit is stripped to nothing adds "2.5 " to the
    // total, as the desktop's does
    // (a line's unit stored null is Python's None: "2 None")
    if (e.unit === undefined) continue;
    const u = pyStrOf(e.unit);
    tot.set(u, (tot.get(u) || 0) + (Number(e.qty) || 0));
  }
  let tail = '';
  if (counted.length && boxed) {
    // `plan`: the job's (jobPoolPlan), as every report boxes them
    for (const grp of boxGroups ? boxGroups.map(g => g.map(poolEntry)) : [counted]) {
      for (const r of jobBoxMoney(grp, plan)) tot.set('BOX', (tot.get('BOX') || 0) + r.boxes);
    }
  } else if (counted.length) {
    tail = `${countWords(counted.reduce((n, c) => n + c[2], 0))} nails & screws counted`;
  }
  if (away.length) {
    tail = `${countWords(away.reduce((n, a) => n + (Number(a.qty) || 0), 0))} nails & `
      + `screws counted, boxed in the ${awayTo} total`;
  }
  let s = [...tot]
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

/** Python's s.rstrip('.'): the dots at the end of a sentence, counted off
 *  from the end -- a regex /\.+$/ tried a long run of dots inside the text
 *  again from every dot of it. */
function rstripDots(s) {
  let b = s.length;
  while (b > 0 && s.charCodeAt(b - 1) === 46) b -= 1;
  return s.slice(0, b);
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
 * footer says this money (reports.js footMoney), so the footer and the
 * Estimate agree: unfiltered, and under the list's floor or group filter
 * the Estimate filtered to that floor and trade, the lines filed there
 * under items not listed too. Under its Labor or Material filter no
 * report is filtered that way, and the footer's hover text says so.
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

// ── the desktop's page (ReportCenterDialog, 3.11) ─────────────────────────
//
// Since v37 every printed report is the desktop's own page, word for word
// and in the same markup (the estimator's decisions of 2026-12-05 and
// 2026-12-07: the words match, the money stays where it helps):
// _doc_header, _grouped_html, _rollup_html, _schedule_html and
// _matlist_html, with the desktop's print palette. tests/report-center.mjs
// holds every report to the desktop's own _build_html, run offscreen.
// What the web adds, and only that: the GRAND TOTAL under the Estimate
// Summary (its Items-list footer's money), its own "Generated by" words,
// and no logo.

const C_DARK = '#1d3a5f';
const C_ACCENT = '#4772b3';
export const C_MUTED = '#6a7480';
export const C_ROW = '#f2f5f9';
export const C_LABOR = '#7a5c14';
const SECT_NAME = { labor: 'LABOR', material: 'MATERIAL' };
const SECT_COL = { labor: C_LABOR, material: '#1d4f7a' };
// the Material List's palette (desktop ML_*)
const ML_BLACK = '#000000';
const ML_FLOOR = '#595959';
const ML_ROOM = '#d9d9d9';
const ML_QTY = '#c00000';
export const ML_RULE = '#b3b3b3';

/** The foot of every report but the Material List (desktop _build_html's
 *  "Generated by ... v3.11 — ..."): the web never claims the desktop's
 *  version number. */
export const GENERATED_BY = 'Generated by Professional Takeoff Tools iPad v37 — Smart Takeoff. Better Estimates.';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'];

/** Today as the desktop's header writes it: strftime("%B %d, %Y"),
 *  "December 07, 2026". */
export function reportDate(d = new Date()) {
  return `${MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')}, ${d.getFullYear()}`;
}

/**
 * The line under the letterhead (desktop _doc_header's flt_line): "All
 * floors · all trades", or "Floor: Level 1   ·   Trade: Framing" as the
 * combos read ('' is "(No Floor Level)" / "(Uncategorized)"; null or
 * undefined no filter), led by "Takeoff: Deck   ·   " in a job of several
 * takeoffs.
 */
export function filterLine(floor = null, trade = null, takeoffName = null) {
  const flt = [];
  if (floor != null) flt.push(`Floor: ${floor || '(No Floor Level)'}`);
  if (trade != null) flt.push(`Trade: ${trade || '(Uncategorized)'}`);
  let line = flt.length ? flt.join('   ·   ') : 'All floors · all trades';
  if (takeoffName) line = `Takeoff: ${takeoffName}   ·   ${line}`;
  return line;
}

/**
 * A report's letterhead (desktop _doc_header): the job's name and
 * "42  ·  Client  ·  0000 Madeup Rd" on the left, the report's title and
 * "subtitle — December 07, 2026" on the right, the filter line under them,
 * then `band` (the versions line, as the desktop hangs it there) and the
 * rule. `takeoffName` (a job of several takeoffs, desktop 3.08): the
 * takeoff the report is of, leading the filter line -- null in a job with
 * Main alone.
 */
export function docHeader(md, title, subtitle, { takeoffName = null, floor = null, trade = null, band = '' } = {}) {
  const pname = md.project_name || '(Untitled project)';
  const line2 = [md.internal_id_number, md.client_name, md.project_address]
    .filter(Boolean).join('  ·  ');
  return '<table width="100%" cellpadding="0" cellspacing="0"><tr>'
    + `<td><span style="font-size:15pt; color:${C_DARK};"><b>${esc(pname)}</b></span><br>`
    + `<span style="font-size:8pt; color:${C_MUTED};">${esc(line2)}</span></td>`
    + `<td align="right"><span style="font-size:12pt; color:${C_ACCENT};"><b>${esc(title)}</b></span><br>`
    + `<span style="font-size:8pt; color:${C_MUTED};">${esc(subtitle)} — ${reportDate()}</span></td>`
    + '</tr></table>'
    + `<p style="font-size:8pt; color:${C_MUTED}; margin-top:2px;">${esc(filterLine(floor, trade, takeoffName))}</p>`
    + `${band}<hr>`;
}

/** The desktop's body font, and where a device has no Segoe UI (an iPad, a
 *  Mac, an Android tablet) the device's own sans-serif: a page that names
 *  only a font the device lacks is printed in the browser's default, which
 *  is a serif (Times on Safari) -- the desktop's Qt falls back to a sans
 *  itself. */
export const PAGE_FONT = "font-family:'Segoe UI', system-ui, sans-serif;";

/** The page a report is printed on: the desktop's body style (its font with
 *  the fallback above), and its rows kept whole across a page break. */
const PAGE_OPEN = '<style>@media print { .ptt-report tr { page-break-inside: avoid; } }</style>'
  + `<div class="ptt-report" style="${PAGE_FONT} font-size:9pt; color:#222;">`;

/**
 * A whole report (desktop _build_html): the letterhead, the body, `tail`
 * (the work not counted, desktop _not_counted_html's place) and the
 * "Generated by" foot -- none on the Material List (`foot` false), which
 * goes to the lumber yard.
 */
export function reportPage(header, body, tail = '', foot = true) {
  return `${PAGE_OPEN}${header}${body}${tail}`
    + (foot ? `<hr><p style="font-size:7.5pt; color:${C_MUTED};">${GENERATED_BY}</p>` : '')
    + '</div>';
}

/** desktop _grouped_html's head cell: white bold words on the dark row. */
const headCell = (attrs, word) => `<td${attrs}><b><font color="white">${word}</font></b></td>`;

/** A section's badge over its table (LABOR / MATERIAL). */
const badge = ctv => '<p style="margin-top:10px;"><span style="font-size:11pt; color:#ffffff;'
  + ` background-color:${SECT_COL[ctv]};"><b>&nbsp;&nbsp;${SECT_NAME[ctv]}&nbsp;&nbsp;</b></span></p>`;

/**
 * The engine behind Estimate Summary, Material Takeoff and Labor Estimate
 * (desktop _grouped_html, 3.11): a badge and a table of its own per
 * section, each with its head row (Item, Qty, Unit, [Rate, Total $],
 * [Sheet], [Notes]); in it the floor band, the trade band (or the other
 * way round), a Sub-group band, the rows by name in small letters, each
 * item's lines under it ("↳ 2x10 joist", no Sheet of their own), a line
 * reported on its own row "(material of Floor A)", the Subtotal and Total
 * rows, the section's TOTAL and the sentence under it.
 *
 * A blank floor or trade is a group of its own, as on the desktop
 * (g1_lbl/g2_lbl): its band reads "(No Floor Level)" or "(Uncategorized)",
 * with its Subtotal and Total like any other.
 *
 * `options.grand` (the Estimate Summary alone: the estimator's decision of
 * 2026-12-07): the GRAND TOTAL under the sections, the Items list's footer
 * money -- the desktop prints none.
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
  let g1 = e => (byFloorFirst ? e.floor : e.category) || '';
  let g2 = e => (byFloorFirst ? e.category : e.floor) || '';
  // a blank level's own words (desktop g1_lbl / g2_lbl)
  let g1Lbl = v => v || (byFloorFirst ? '(No Floor Level)' : '(Uncategorized)');
  let g2Lbl = v => v || (byFloorFirst ? '(Uncategorized)' : '(No Floor Level)');
  if (options.groupBy === 'wa' && options.areaNames) {
    // Grouped by work area (desktop 3.11): each area's work under its name,
    // the rest under "Not in a work area" -- the same rows and totals.
    // `wa`: the entry's area by name, '' none (collectItems' areaNames).
    g1 = e => e.wa || '';
    g2 = e => e.category || '';
    g1Lbl = v => (v ? `Work area ${v}` : 'Not in a work area');
    g2Lbl = v => v || '(Uncategorized)';
  }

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

  const incCosts = options.costs;
  const incSheets = !!options.sheets;
  const incNotes = !!options.notes;
  const incMats = !!options.materials;
  const incSubs = !!options.subtotals;
  const ncols = 3 + (incCosts ? 2 : 0) + (incSheets ? 1 : 0) + (incNotes ? 1 : 0);
  const opts = { costs: incCosts, materials: incMats };
  const out = [];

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
  const otherOf = c => (c === 'labor' ? 'material' : 'labor');
  const boxOf = c => ({ lines: boxHome[c], money: pyFloatSum(boxesMoney(boxHome[c], plan).map(r => r.money)),
    awayTo: SECT_NAME[otherOf(c)], plan });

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
    let said = jobBoxSaid(boxesMoney(home, plan), away, SECT_NAME[other], olderBoxes, credit);
    const goneOut = sits.filter(a => !home.includes(a)).map(a => a.cost || 0);
    let gone = pyFloatSum(goneOut.filter(c => c > 0));
    if (gone > 0.004) {
      said = `${said ? `${said} ` : ''}The ${money(gone)} that the counted nails and screws of these `
        + `items carry is charged in the ${SECT_NAME[other]} total, with `
        + 'the boxes, so this total is that much less than its items add up to.';
    }
    gone = pyFloatSum(goneOut.filter(c => c < 0));
    if (gone < -0.004) {
      // priced below zero (desktop 3.11 review): its boxes are bought in the
      // other total, where the money is not charged
      said = `${said ? `${said} ` : ''}The ${money(gone)} that the counted nails and screws of these `
        + `items carry goes to the ${SECT_NAME[other]} total, with `
        + `the boxes, so this total is ${money(-gone)} more than its items add up to.`;
    }
    return said;
  };

  // each section's money as its TOTAL comes to it, for the GRAND TOTAL
  const sectMoney = [];
  const ind = '&nbsp;'.repeat(6);
  for (const ctv of ['labor', 'material']) {
    const sect = sorted.filter(r => costClass(r.costType) === ctv);
    if (!sect.length) continue;
    out.push(badge(ctv));
    out.push('<table width="100%" cellpadding="3" cellspacing="0">');
    const hdr = [headCell(' width="38%"', 'Item'), headCell(' align="right" width="10%"', 'Qty'),
      headCell(' width="8%"', 'Unit')];
    if (incCosts) hdr.push(headCell(' align="right" width="10%"', 'Rate'), headCell(' align="right" width="12%"', 'Total $'));
    if (incSheets) hdr.push(headCell(' width="10%"', 'Sheet'));
    if (incNotes) hdr.push(headCell('', 'Notes'));
    out.push(`<tr bgcolor="${C_DARK}">${hdr.join('')}</tr>`);

    let acc2 = [];
    let acc1 = [];
    let parity = 0;
    const flush2 = prev2 => {
      if (incSubs && acc2.length) {
        out.push(`<tr bgcolor="#eef1f6"><td colspan="${ncols}" align="right" `
          + `style="font-size:8pt;"><i>Subtotal ${esc(g2Lbl(prev2))}: `
          + `&nbsp;${esc(totalString(acc2, opts))}</i></td></tr>`);
      }
    };
    const flush1 = prev1 => {
      if (incSubs && acc1.length) {
        out.push(`<tr bgcolor="#dde4ee"><td colspan="${ncols}" align="right">`
          + `<b><font color="${C_DARK}">Total ${esc(g1Lbl(prev1))}: `
          + `&nbsp;${esc(totalString(acc1, opts))}</font></b></td></tr>`);
      }
    };
    let prev1 = null;
    let prev2 = null;
    let cursub = null;
    let first = true;
    for (const r of sect) {
      const v1 = g1(r);
      const v2 = g2(r);
      const sub = r.sub || '';
      // a new floor (or trade) closes the group under it too, also when the
      // next one has the same name: Level 1's Framing and Level 2's Framing
      // are two subtotals (desktop 3.10)
      if (!first && (v2 !== prev2 || v1 !== prev1)) { flush2(prev2); acc2 = []; }
      if (!first && v1 !== prev1) { flush1(prev1); acc1 = []; }
      if (v1 !== prev1 || first) {
        out.push(`<tr><td colspan="${ncols}" style="font-size:10pt; color:${C_DARK};">`
          + `<b>${esc(g1Lbl(v1))}</b></td></tr>`);
        prev1 = v1; prev2 = null; cursub = null;
      }
      if (v2 !== prev2) {
        out.push(`<tr><td colspan="${ncols}" style="font-size:9pt; color:${C_ACCENT};">`
          + `&nbsp;&nbsp;<b>${esc(g2Lbl(v2))}</b></td></tr>`);
        prev2 = v2; cursub = null;
      }
      // a Sub-group band under the trade (or floor) band each time the
      // Sub-group changes, none for a row without one
      if (sub !== cursub) {
        if (sub) {
          out.push(`<tr><td colspan="${ncols}" style="font-size:8.5pt; color:${C_MUTED};">`
            + `&nbsp;&nbsp;&nbsp;&nbsp;<b>${esc(sub)}</b></td></tr>`);
        }
        cursub = sub;
      }
      first = false;

      if (!options.totalsOnly) {
        const bg = parity ? ` bgcolor="${C_ROW}"` : '';
        parity ^= 1;
        let nm = esc(rowName(r));
        if (r.standaloneMat) {
          // a line reported on a row of its own names its item (desktop
          // _grouped_html: "(material of Floor A)")
          nm += ` <font color="${C_MUTED}" style="font-size:7.5pt;">(material of ${esc(r.ofName || '')})</font>`;
        }
        if (r.selfIntersects) {
          // A crossed outline reads as a small or zero area under the
          // shoelace formula. Flagged rather than quietly totalled (the web's
          // own word: the desktop flags it on the sheet)
          nm += ` <font color="#aa3333"><b>⚠ outline crosses itself</b></font>`;
        }
        const cells = [`<td>${ind}${nm}</td>`, `<td align="right">${fmtQty(r.qty)}</td>`,
          `<td>${esc(pyStrOf(r.unit))}</td>`];
        if (incCosts) {
          // a counted nail or screw line: the price of ONE BOX (desktop _rate_text)
          cells.push(`<td align="right">${r.rate ? esc(rateText(r)) : ''}</td>`);
          // (moneyCell: a credit that rounds to nothing reads $0.00, never $-0.00)
          cells.push(`<td align="right"><b>${moneyCell(r.cost)}</b></td>`);
        }
        if (incSheets) cells.push(`<td>${esc(r.sheet || '')}</td>`);
        if (incNotes) {
          cells.push(`<td style="font-size:8pt; color:${C_MUTED};">${esc(r.reportNotes ?? r.notes ?? '')}</td>`);
        }
        out.push(`<tr${bg}>${cells.join('')}</tr>`);

        if (incMats && !r.standaloneMat) {
          for (const a of r.materials || []) {
            const mc = [`<td>${ind}&nbsp;&nbsp;&nbsp;↳ <font color="${C_MUTED}">${esc(rowName(a))}</font></td>`,
              `<td align="right"><font color="${C_MUTED}">${fmtQty(a.qty)}</font></td>`,
              `<td><font color="${C_MUTED}">${esc(pyStrOf(a.unit))}</font></td>`];
            if (incCosts) {
              mc.push(`<td align="right"><font color="${C_MUTED}">${a.rate ? esc(rateText(a)) : ''}</font></td>`);
              mc.push(`<td align="right"><font color="${C_MUTED}">${moneyCell(a.cost)}</font></td>`);
            }
            // a line has no Sheet of its own: its item's is the row above
            if (incSheets) mc.push('<td></td>');
            if (incNotes) mc.push(`<td style="font-size:7.5pt; color:${C_MUTED};">${esc(a.notes || '')}</td>`);
            out.push(`<tr>${mc.join('')}</tr>`);
          }
        }
      }
      acc2.push(r); acc1.push(r);
    }
    flush2(prev2);
    flush1(prev1);
    // The section total is always printed, subtotals switch or not: it is
    // the number the reader came for -- counted nails and screws as the
    // report's boxes, charged whole at the box price in place of the shares
    sectMoney.push(totalMoney(sect, opts, true, boxOf(ctv)));
    out.push(`<tr bgcolor="${SECT_COL[ctv]}"><td colspan="${ncols}" align="right">`
      + `<b><font color="white">${SECT_NAME[ctv]} TOTAL: &nbsp;`
      + `${esc(totalString(sect, opts, true, boxOf(ctv)))}</font></b></td></tr>`);
    const said = incCosts ? boxSentence(ctv, sect) : '';
    if (said) {
      // why the total is more than the items' subtotals add up to
      out.push(`<tr><td colspan="${ncols}" align="right" style="font-size:8pt;">`
        + `<i><font color="${C_MUTED}">${esc(said)}</font></i></td></tr>`);
    }
    out.push('</table>');
  }
  if (!out.length) {
    return `<p style="color:${C_MUTED};"><i>No matching items.</i></p>`;
  }

  if (options.grand) {
    // The GRAND TOTAL (the Estimate Summary's alone, the estimator's
    // decision of 2026-12-07: the Items list's footer says this money):
    // the whole selection, per unit, and the money -- each section's boxes
    // charged once, the sections' sets added up. Its money is the section
    // totals above it AS PRINTED added up, a credit too (a section that
    // comes to $-250.00 prints it: the page adds up as printed, to the cent
    // -- $10.01 and $-5.00 make $5.01, where the raw lines, rounded once,
    // made $5.00: 3.11 review).
    const grandBox = grandBoxOf(boxHome, plan);
    out.push(`<table class="grand" width="100%" cellpadding="3" cellspacing="0"><tr bgcolor="${C_DARK}">`
      + '<td align="right"><b><font color="white">GRAND TOTAL: &nbsp;'
      + `${esc(totalString(sorted, opts, true, grandBox, sectionsAddedUp(sectMoney)))}</font></b></td></tr></table>`);
  }
  return out.join('');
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
    if (ap) said += `. ${rstripDots(ap)}`;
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
  const out = [];
  for (const ct of ['labor', 'material']) {
    // by name in small letters, as Python's sorted() orders them (desktop
    // _rollup_html): letter by letter by its number, not by language rules
    const sec = list.filter(b => b.costType === ct)
      .sort((a, b) => pyStrCmp(String(a.name).toLowerCase(), String(b.name).toLowerCase()));
    if (!sec.length) continue;
    // a badge and a table of its own per section, its head row Item, Total
    // Qty, Unit, [Total $], Line Items (desktop _rollup_html)
    out.push(badge(ct));
    out.push('<table width="100%" cellpadding="3" cellspacing="0">');
    out.push(`<tr bgcolor="${C_DARK}">${headCell(' width="48%"', 'Item')}`
      + `${headCell(' align="right" width="14%"', 'Total Qty')}${headCell(' width="12%"', 'Unit')}`
      + `${showCost ? headCell(' align="right" width="14%"', 'Total $') : ''}`
      + `${headCell(' align="right"', 'Line Items')}</tr>`);
    let parity = 0;
    for (const b of sec) {
      const bg = parity ? ` bgcolor="${C_ROW}"` : '';
      parity ^= 1;
      const said = b.said ? ` <font color="${C_MUTED}" style="font-size:7.5pt;">(${esc(b.said)})</font>` : '';
      out.push(`<tr${bg}><td>${esc(b.name)}${said}</td>`
        + `<td align="right">${fmtQty(b.qty)}</td><td>${esc(pyStrOf(b.unit))}</td>`
        + (showCost ? `<td align="right"><b>${moneyCell(b.cost)}</b></td>` : '')
        + `<td align="right">${b.n}</td></tr>`);
    }
    // The section's total is its money alone, and only when the costs are
    // shown (desktop _rollup_html): "MATERIAL TOTAL: $1,234.50". Its rows
    // are of every unit, so no sum of their quantities is a quantity; and
    // a section with no priced row says $0.00 when the other section is
    // priced. (Python's sum(), as the desktop adds the rows' money -- and
    // rounded as printed, as the desktop 3.11 rounds it: rows that cancel to
    // the cent read $0.00, never "$-0.00"; a credit reads "$-250.00".)
    if (showCost) {
      out.push(`<tr bgcolor="${SECT_COL[ct]}"><td colspan="5" align="right"><b><font color="white">`
        + `${SECT_NAME[ct]} TOTAL: ${money(pyRound(pyFloatSum(sec.map(b => b.cost)), 2) + 0)}`
        + '</font></b></td></tr>');
    }
    out.push('</table>');
  }
  if (!out.length) return `<p style="color:${C_MUTED};"><i>No matching items.</i></p>`;
  return out.join('');
}

/** A value as Python's str() writes it in a schedule cell: '' for none. */
function pinText(v) {
  return v === undefined || v === null ? '' : String(v);
}

/**
 * The window and door schedules (desktop _schedule_html): Pin #, Window
 * No., Width, Height, [Sheet], Floor, [Notes] -- "—" for a mark or a size
 * not typed yet, "TOTAL: 3 windows  (1 without size yet)", and "No window
 * pins found." with none. `rows`: the schedule's own rows (scheduleRows).
 */
export function scheduleHtml(rows, kind, options = {}) {
  const noun = kind === 'window' ? 'Window' : 'Door';
  const srows = rows.slice().sort((a, b) => (Number(a.seq) || 0) - (Number(b.seq) || 0));
  if (!srows.length) return `<p style="color:${C_MUTED};"><i>No ${noun.toLowerCase()} pins found.</i></p>`;
  const hdr = ['Pin #', `${noun} No.`, 'Width', 'Height'];
  if (options.sheets) hdr.push('Sheet');
  hdr.push('Floor');
  if (options.notes) hdr.push('Notes');
  const out = ['<table width="100%" cellpadding="3" cellspacing="0">',
    `<tr bgcolor="${C_DARK}">${hdr.map(h => headCell('', h)).join('')}</tr>`];
  let parity = 0;
  let noSize = 0;
  for (const r of srows) {
    if (!(r.w || r.h)) noSize += 1;
    const bg = parity ? ` bgcolor="${C_ROW}"` : '';
    parity ^= 1;
    const cells = [esc(pinText(r.seq)), esc(r.mark) || '—', esc(r.w) || '—', esc(r.h) || '—'];
    if (options.sheets) cells.push(esc(r.sheet));
    cells.push(esc(r.floor));
    if (options.notes) cells.push(esc(r.notes));
    out.push(`<tr${bg}>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`);
  }
  let summary = `TOTAL: ${srows.length} ${noun.toLowerCase()}s`;
  if (noSize) summary += `  (${noSize} without size yet)`;
  out.push(`<tr bgcolor="${C_DARK}"><td colspan="${hdr.length}" align="right">`
    + `<b><font color="white">${summary}</font></b></td></tr>`);
  out.push('</table>');
  return out.join('');
}

/** A full-width colour band of the Material List (desktop _matlist_band). */
function mlBand(text, bg, fg, size, pad = 5) {
  return `<table width="100%" cellpadding="${pad}" cellspacing="0" border="0"><tr><td bgcolor="${bg}" align="center">`
    + `<span style="font-size:${size}pt;color:${fg};font-weight:bold;">${esc(text)}</span></td></tr></table>`;
}

/** Python's str.strip() of a metadata or settings value ('' for none). */
const mdStrip = v => classStrip(v || '');

/**
 * The Material List's letterhead (desktop _matlist_header): the company's
 * name and "address  ·  phone  ·  email  ·  Lic. #" (this device's
 * Settings), then "Project: #42 - Job" and "Address: 0000 Madeup Rd".
 */
function matListHeader(md, company) {
  const co = company || {};
  const cname = mdStrip(co.company_name);
  const cbits = ['company_address', 'company_phone', 'company_email'].map(k => mdStrip(co[k])).filter(Boolean);
  const lic = mdStrip(co.company_license);
  if (lic) cbits.push(`Lic. ${lic}`);
  const num = mdStrip(md.internal_id_number);
  const pname = mdStrip(md.project_name) || '(Untitled project)';
  const proj = num ? `#${num} - ${pname}` : pname;
  const addr = mdStrip(md.project_address);
  const left = [];
  if (cname) left.push(`<span style="font-size:13pt;font-weight:bold;">${esc(cname)}</span><br>`);
  if (cbits.length) left.push(`<span style="font-size:8pt;color:#555555;">${esc(cbits.join('  ·  '))}</span><br>`);
  if (cname || cbits.length) left.push('<br>');
  left.push(`<span style="font-size:10.5pt;"><b>Project:</b>&nbsp;${esc(proj)}</span><br>`);
  if (addr) left.push(`<span style="font-size:10.5pt;"><b>Address:</b>&nbsp;${esc(addr)}</span>`);
  return '<table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
    + `<td style="vertical-align:top;">${left.join('')}</td></tr></table>`;
}

/**
 * The yard sheet (desktop _matlist_html): the letterhead, "Takeoff Name:"
 * over a black band "#42 - Job" ("#42 - Job - Deck" in a job of several
 * takeoffs), then a floor band and each room band under it in FIRST-SEEN
 * order (so it reads in the order the estimator worked), each room's lines
 * numbered L# 1, 2, 3 ... through the whole list, its quantity in red, its
 * unit, the Item and its Purpose -- no Notes, no money. Nails and screws
 * counted on their items are asked for once, as the job's boxes, in a band
 * of their own at the end, their L# running on and their words in Purpose.
 * `items`: the list's lines (every material made a row of its own by the
 * caller); `company`: this device's Settings, for the letterhead.
 */
export function matListHtml(md, items, takeoffName = null, filtered = [], plan = null, company = null) {
  // Nails and screws COUNTED on their items (desktop round 4) are not listed
  // room by room: the yard is asked for the job's boxes, once, in a band of
  // their own at the end (desktop _matlist_html).
  const counted = items.filter(l => l.boxOf);
  const lines = counted.length ? items.filter(l => !l.boxOf) : items;
  // floor -> room -> lines, each in the order first seen (desktop
  // _matlist_html's tree): a floor's rooms are printed together, under it,
  // whichever floor the lines between them are on. The room is the line's
  // TRADE alone -- a Sub-group does not make a room of its own; a blank
  // floor or room is said, as the desktop's bands say it
  const floors = new Map();
  for (const l of lines) {
    const fl = classStrip(l.floor) || '(No Floor Level)';
    const rm = classStrip(l.category) || '(Uncategorized)';
    if (!floors.has(fl)) floors.set(fl, new Map());
    const rooms = floors.get(fl);
    if (!rooms.has(rm)) rooms.set(rm, []);
    rooms.get(rm).push(l);
  }

  const out = [matListHeader(md, company)];
  let takeoff = classStrip(md.project_name || 'Material List');
  const num = mdStrip(md.internal_id_number);
  if (num) takeoff = `#${num} - ${takeoff}`;
  // The band is literally the takeoff's name: in a job of several, the one
  // he printed.
  if (takeoffName) takeoff = `${takeoff} - ${takeoffName}`;
  out.push('<p align="center" style="font-size:9pt;color:#555555;margin-bottom:2px;">Takeoff Name:</p>');
  out.push(mlBand(takeoff, ML_BLACK, '#ffffff', 15, 6));

  if (!lines.length && !counted.length) {
    out.push('<p style="font-size:10pt;color:#777777;">No material items in this selection.</p>');
    return out.join('');
  }

  const W = ['6%', '9%', '7%', '45%', '33%'];
  const rule = `border-bottom:1px dashed ${ML_RULE};`;
  // one line of the list: L#, the quantity in red, the unit, the Item and
  // its Purpose (desktop _matlist_html's row)
  const row = (n, qty, unit, name, purpose) => '<tr>'
    + `<td width="${W[0]}" style="${rule}"><span style="font-size:7.5pt;color:#888888;font-style:italic;">${n}</span></td>`
    + `<td width="${W[1]}" align="right" style="${rule}"><span style="font-size:11pt;color:${ML_QTY};font-weight:bold;">${esc(qty)}</span></td>`
    + `<td width="${W[2]}" style="${rule}"><span style="font-size:7.5pt;color:#444444;font-style:italic;">&nbsp;${esc(unit)}</span></td>`
    + `<td width="${W[3]}" style="${rule}"><span style="font-size:10pt;font-weight:bold;">${esc(name)}</span></td>`
    + `<td width="${W[4]}" style="${rule}border-left:1px dashed ${ML_RULE};">`
    + `<span style="font-size:9.5pt;color:#333333;font-style:italic;">&nbsp;${esc(purpose)}</span></td></tr>`;
  const headSpan = w => `<span style="font-size:8pt;color:#555555;">${w}</span>`;
  const head = '<table width="100%" cellpadding="3" cellspacing="0" border="0"><thead><tr>'
    + `<td width="${W[0]}">${headSpan('L#:')}</td>`
    + `<td width="${W[1]}" align="right">${headSpan('Qty.:')}</td>`
    + `<td width="${W[2]}"></td>`
    + `<td width="${W[3]}" align="center">${headSpan('Item:')}</td>`
    + `<td width="${W[4]}" align="center" style="border-left:1px dashed ${ML_RULE};">${headSpan('Purpose:')}</td>`
    + '</tr></thead>';
  let n = 0;
  for (const [fl, rooms] of floors) {
    out.push(mlBand(fl, ML_FLOOR, '#ffffff', 12));
    for (const [rm, ls] of rooms) {
      out.push(mlBand(rm, ML_ROOM, '#1a1a1a', 12));
      const body = ls.map(l => { n += 1; return row(n, fmtQty(l.qty || 0), l.unit || '', rowName(l), l.purpose || ''); });
      // no Subtotal row under a room: the desktop's list has none (the
      // estimator's decision 2026-12-05) -- a yard sheet adds nothing up
      out.push(`${head}${body.join('')}</table>`);
    }
  }
  if (counted.length) {
    // the job's boxes as every report boxes them (jobBoxMoney, with the
    // job's plan: desktop 3.10)
    const pooled = jobBoxMoney(counted.map(poolEntry), plan);
    // A list filtered to one floor (or trade) boxes only the nails on it:
    // headed "whole job", one floor's nails read as the job's nail order at
    // the yard (desktop _matlist_html, 3.09)
    out.push(mlBand(filtered.length
      ? `Nails and screws - ${filtered.join(', ')} only, not the whole job`
      : 'Nails and screws - whole job', ML_FLOOR, '#ffffff', 12));
    const body = pooled.map(p => {
      n += 1;
      let said = `${countWords(p.count)} counted on ${p.lines} line${p.lines !== 1 ? 's' : ''}, `
        + `boxes of ${countWords(p.per_box)}`;
      // lines of one nail under two names share their boxes at one price;
      // a line of the same nail kept out of them says why (desktop 3.10)
      const pw = pooledNamesWords(p);
      if (pw) said += `; ${pw}`;
      const aw = apartWords(p);
      if (aw) said += `; ${aw}`;
      return row(n, fmtQty(p.boxes), 'BOX', p.name, said);
    });
    out.push(`<table width="100%" cellpadding="3" cellspacing="0" border="0">${body.join('')}</table>`);
  }
  return out.join('');
}

export { notesWithPurpose };
