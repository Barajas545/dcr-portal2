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
import { pyMoney, pyQty } from '../core/pyformat.js';
import {
  poolBoxes, countWords, boxPriceWords, jobBoxMoney, jobBoxSaid, boxProductKey,
} from '../core/framing-lines.js';

const CT_ORDER = { labor: 0, material: 1 };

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
  boxGroups = null) {
  const tot = {};
  const here = countedIn(entries, mats);
  const asCounted = a => [a.name, a.boxOf, Number(a.qty) || 0];
  let counted = here.map(asCounted);
  let away = [];
  if (boxed && boxLines) {
    away = here.filter(a => !boxLines.includes(a));
    counted = boxLines.map(asCounted);
  }
  for (const e of entries) {
    if (e.boxOf) continue;
    const u = e.unit || '';
    if (!u) continue;
    tot[u] = (tot[u] || 0) + (Number(e.qty) || 0);
  }
  let tail = '';
  if (counted.length && boxed) {
    for (const grp of boxGroups ? boxGroups.map(g => g.map(asCounted)) : [counted]) {
      for (const r of poolBoxes(grp)) tot.BOX = (tot.BOX || 0) + r.boxes;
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
  return money(Number(e.rate) || 0);
}

/** desktop _job_box_money of counted report entries. */
export function boxesMoney(lines) {
  return lines.length
    ? jobBoxMoney(lines.map(a => [a.name, a.boxOf, Number(a.qty) || 0, a.boxPrice || 0, a.cost || 0]))
    : [];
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
 * sentence saying why. null when no line is charged by the box.
 */
export function wholeBoxRest(items) {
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
        const k = boxProductKey(e.name);
        olderBoxes[k] = (olderBoxes[k] || 0) + (Number(e.qty) || 0);
      }
    }
  }
  const recs = [...boxesMoney(home.labor), ...boxesMoney(home.material)];
  const whole = recs.reduce((n, x) => n + x.money, 0);
  if (!(whole > 0)) return null;
  const share = countedIn(items, true).reduce((n, a) => n + (a.cost || 0), 0);
  return { money: whole - share, said: jobBoxSaid(recs, 0, '', olderBoxes) };
}

/**
 * The total string for a set of entries: the per-unit list, and the money if
 * costs are on. Associated-material cost counts only when materials are shown,
 * because that is the number the reader can see being added up. `box` (a
 * section's total, desktop 3.09): { lines, money, awayTo, groups } -- the
 * counted lines whose boxes are charged here, and their whole boxes' money,
 * charged IN PLACE of the items' shares of them; a subtotal keeps the shares.
 */
export function totalString(entries, { costs, materials }, boxed = false, box = null) {
  let s = unitTotals(entries, boxed, !!materials, box ? box.lines : null, box ? box.awayTo : '',
    box ? box.groups || null : null);
  if (costs) {
    let mv = 0;
    for (const e of entries) {
      mv += e.cost || 0;
      if (materials) for (const m of e.materials || []) mv += m.cost || 0;
    }
    if (boxed && box) {
      for (const a of countedIn(entries, !!materials)) mv -= a.cost || 0;
      mv += box.money;
    }
    if (mv > 0.004) s += `${s ? '   ·   ' : ''}${money(mv)}`;
  }
  return s || '—';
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
 * then Floor. A blank level prints no band of its own but still closes the
 * group below it, so an item with no sub-group never inherits the previous
 * item's heading.
 */
export function groupedHtml(items, options) {
  const byFloorFirst = options.groupBy !== 'tf';
  const g1 = e => (byFloorFirst ? e.floor : e.category) || '';
  const g2 = e => (byFloorFirst ? e.category : e.floor) || '';
  const g1Label = byFloorFirst ? 'Floor' : 'Trade';
  const g2Label = byFloorFirst ? 'Trade' : 'Floor';

  const sorted = items.slice().sort((a, b) => {
    const ka = [CT_ORDER[a.costType] ?? 1, g1(a), g2(a), a.sub || ''];
    const kb = [CT_ORDER[b.costType] ?? 1, g1(b), g2(b), b.sub || ''];
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] < kb[i] ? -1 : 1;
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

  let ct = null, k1 = null, k2 = null;
  let sectAcc = [], acc1 = [], acc2 = [];
  const opts = { costs: options.costs, materials: options.materials };
  const incMats = !!options.materials;

  // The counted nail and screw lines on this report share ONE set of boxes,
  // charged once (desktop _grouped_html, 3.09): in the section of the line's
  // own cost type (a nail is MATERIAL), or where it sits when the report has
  // no such section -- pooled per section, a labor item's nails were boxed
  // in the LABOR total AND the MATERIAL total.
  const sections = ['labor', 'material'].filter(c => sorted.some(r => r.costType === c));
  const boxHome = { labor: [], material: [] };
  // ...and the box lines of items that buy their own whole boxes (framed
  // before the count), by product, to say beside the counted boxes
  const olderBoxes = {};
  // (in the rows' own order, as the desktop fills box_home before it sorts:
  // a sentence listing the box prices of one nail names them in that order)
  for (const r of items) {
    for (const a of countedIn([r], incMats)) {
      const own = a.costType || 'material';
      boxHome[sections.includes(own) ? own : r.costType].push(a);
    }
    for (const e of (r.standaloneMat || !incMats) ? [r] : [r, ...(r.materials || [])]) {
      if (String(e.unit || '').trim().toUpperCase() === 'BOX' && !e.boxOf) {
        const k = boxProductKey(e.name);
        olderBoxes[k] = (olderBoxes[k] || 0) + (Number(e.qty) || 0);
      }
    }
  }
  const SECT = { labor: 'LABOR', material: 'MATERIAL' };
  const otherOf = c => (c === 'labor' ? 'material' : 'labor');
  const boxOf = c => ({ lines: boxHome[c], money: boxesMoney(boxHome[c]).reduce((n, r) => n + r.money, 0),
    awayTo: SECT[otherOf(c)] });

  const flush2 = () => {
    if (options.subtotals && acc2.length && k2) {
      span('sub2', `<i>Subtotal ${esc(k2)}: &nbsp;${esc(totalString(acc2, opts))}</i>`);
    }
    acc2 = [];
  };
  const flush1 = () => {
    flush2();
    if (options.subtotals && acc1.length && k1) {
      span('sub1', `Total ${esc(g1Label)} ${esc(k1)}: &nbsp;${esc(totalString(acc1, opts))}`);
    }
    acc1 = [];
  };
  // desktop _grouped_html's sentence under a section's total
  const boxSentence = (ctv, sect) => {
    const home = boxHome[ctv];
    const sits = countedIn(sect, incMats);
    const away = home.filter(a => !sits.includes(a)).reduce((n, a) => n + (a.cost || 0), 0);
    const other = otherOf(ctv);
    let said = jobBoxSaid(boxesMoney(home), away, SECT[other], olderBoxes);
    const gone = sits.filter(a => !home.includes(a)).reduce((n, a) => n + (a.cost || 0), 0);
    if (gone > 0.004) {
      said = `${said ? `${said} ` : ''}The ${money(gone)} that the counted nails and screws of these `
        + `items carry is charged in the ${SECT[other]} total, with `
        + 'the boxes, so this total is that much less than its items add up to.';
    }
    return said;
  };
  const flushSection = () => {
    flush1();
    if (sectAcc.length && ct) {
      // The section total is always printed, subtotals switch or not: it is
      // the number the reader came for.
      const ctv = costClass(ct);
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
      if (k1) span('band floor', `&nbsp;&nbsp;${esc(g1Label)}: ${esc(k1)}`);
    }
    if (g2(it) !== k2) {
      flush2();
      k2 = g2(it);
      if (k2) span('band cat', `&nbsp;&nbsp;&nbsp;&nbsp;${esc(g2Label)}: ${esc(k2)}`);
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
  // Each section's boxes, charged once: the sections' sets added up.
  const grandBox = {
    lines: [...boxHome.labor, ...boxHome.material],
    groups: [boxHome.labor, boxHome.material].filter(g => g.length),
    money: boxOf('labor').money + boxOf('material').money,
    awayTo: '',
  };
  out.push(`<tr class="grand"><td colspan="${nCols}">GRAND TOTAL: &nbsp;` +
    `${esc(totalString(sorted, opts, true, grandBox))}</td></tr>`);
  out.push('</tbody></table></div>');
  return out.join('');
}

function itemRow(e, options, cols, numCol, isMaterial = false) {
  const cells = [];
  let name = esc(e.name || '(unnamed)');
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
    cells.push(e.cost ? money(e.cost) : '');
  }
  if (options.notes) cells.push(`<span class="note">${esc(e.notes || '')}</span>`);
  return `<tr class="${isMaterial ? 'mat' : ''}">${cells.map((c, i) =>
    `<td${numCol(i) ? ' class="n"' : ''}>${c}</td>`).join('')}</tr>`;
}

/** Same-named quantities merged into one line each. */
export function rollupHtml(items, options) {
  // Every item's lines are merged whatever the Materials tick says (desktop
  // _rollup_html walks r['mats'] always): a summary of the job's quantities
  // without the lines left out their labor and material money, and the
  // counted nails' boxes.
  const rows = [];
  for (const it of items) {
    rows.push(it);
    for (const m of it.materials) rows.push(m);
  }
  const buckets = new Map();
  for (const r of rows) {
    // The key is cost type, lower-cased name and unit — a material and a
    // measured item of the same name and unit merge, which is the point.
    // Nails and screws COUNTED on their items (desktop round 4) are bought
    // here as boxes, once for the whole selection, on the line of that
    // product's boxes -- beside any boxes an older item bought itself
    // (desktop _rollup_html). Their money is the count's, never re-priced.
    const unit = r.boxOf ? 'BOX' : r.unit;
    const key = `${r.costType}\x00${String(r.name).toLowerCase()}\x00${unit}`;
    const b = buckets.get(key) || {
      costType: r.costType, name: r.name, unit, qty: 0, cost: 0, n: 0,
    };
    // a counted line's own money is its share of a box: the bucket charges
    // the job's WHOLE boxes at the box price instead (desktop 3.09)
    if (r.boxOf) {
      (b.counted || (b.counted = [])).push([r.name, r.boxOf, Number(r.qty) || 0,
        r.boxPrice || 0, r.cost || 0]);
    } else {
      b.qty += Number(r.qty) || 0;
      b.cost += r.cost || 0;
    }
    b.n += 1;
    buckets.set(key, b);
  }
  const list = [...buckets.values()];
  for (const b of list) {
    if (!b.counted) continue;
    const listed = b.qty;
    const pooled = jobBoxMoney(b.counted);
    b.qty = listed + pooled.reduce((n, p) => n + p.boxes, 0);
    // the job's WHOLE boxes at the box price, beside what older items' own
    // box lines cost (desktop _rollup_html)
    b.cost += pooled.reduce((n, p) => n + p.money, 0);
    let said = pooled.map(p => {
      let w = `${countWords(p.count)} counted, boxes of ${countWords(p.per_box)}`;
      if (p.money > 0) {
        w += ` at ${money(p.price)} a box`
          + (p.prices.length > 1 ? ' (the average of their box prices)' : '')
          + `; the items' own lines carry ${money(p.share)} of it`;
      }
      return w;
    }).join('; ');
    if (listed) said = `${fmtQty(listed)} BOX bought by older items + ${said}`;
    b.said = said;
    delete b.counted;
  }
  const showCost = options.costs && list.some(b => b.cost > 0);
  const nCols = showCost ? 5 : 4;
  const out = [`<table><thead><tr><th>Item</th><th class="n">Qty</th><th>Unit</th>` +
    `<th class="n">Lines</th>${showCost ? '<th class="n">Total</th>' : ''}</tr></thead><tbody>`];

  for (const ct of ['labor', 'material']) {
    const sec = list.filter(b => b.costType === ct)
      .sort((a, b) => String(a.name).toLowerCase().localeCompare(String(b.name).toLowerCase()));
    if (!sec.length) continue;
    out.push(`<tr class="band ${ct}"><td colspan="${nCols}">${ct === 'labor' ? 'LABOR' : 'MATERIAL'}</td></tr>`);
    for (const b of sec) {
      const said = b.said ? ` <span class="dim">(${esc(b.said)})</span>` : '';
      out.push(`<tr><td>${esc(b.name || '(unnamed)')}${said}</td><td class="n">${fmtQty(b.qty)}</td>` +
        `<td>${esc(b.unit)}</td><td class="n">${b.n}</td>` +
        (showCost ? `<td class="n">${b.cost ? money(b.cost) : ''}</td>` : '') + '</tr>');
    }
    out.push(`<tr class="sect ${ct}"><td colspan="${nCols}">` +
      `${ct === 'labor' ? 'LABOR' : 'MATERIAL'} TOTAL: &nbsp;${esc(totalString(sec, { costs: showCost, materials: false }))}` +
      `</td></tr>`);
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
export function matListHtml(md, items, options, takeoffName = null, filtered = []) {
  // The caller has already promoted every material to a row of its own, so
  // these ARE the lines — flattening again here would drop the parents that
  // carry no materials.
  // Nails and screws COUNTED on their items (desktop round 4) are not listed
  // room by room: the yard is asked for the job's boxes, once, in a band of
  // their own at the end (desktop _matlist_html).
  const counted = items.filter(l => l.boxOf);
  const lines = counted.length ? items.filter(l => !l.boxOf) : items;
  const groups = [];
  const index = new Map();
  for (const l of lines) {
    const key = `${l.floor || ''}\x00${l.sub || l.category || ''}`;
    if (!index.has(key)) {
      index.set(key, groups.length);
      groups.push({ floor: l.floor || '', room: l.sub || l.category || '', lines: [] });
    }
    groups[index.get(key)].lines.push(l);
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
    const heading = [grp.floor, grp.room].filter(Boolean).join('  —  ') || 'General';
    out.push('<table style="margin-bottom:16px"><thead>' +
      `<tr><th colspan="5" style="background:#005580">${esc(heading)}</th></tr>` +
      '<tr><th>Item</th><th>Purpose</th><th class="n">Qty</th><th>Unit</th><th>Notes</th></tr>' +
      '</thead><tbody>');
    for (const l of grp.lines) {
      out.push(`<tr><td>${esc(l.name || '(unnamed)')}</td><td>${esc(l.purpose || '')}</td>` +
        `<td class="n">${fmtQty(l.qty)}</td><td>${esc(l.unit)}</td>` +
        `<td class="note">${esc(l.notes || '')}</td></tr>`);
    }
    out.push(`<tr class="sub2"><td colspan="5"><i>Subtotal: &nbsp;` +
      `${esc(unitTotals(grp.lines))}</i></td></tr>`);
    out.push('</tbody></table>');
  }
  if (counted.length) {
    const pooled = poolBoxes(counted.map(l => [l.name, l.boxOf, Number(l.qty) || 0]));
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
      const said = `${countWords(p.count)} counted on ${p.lines} line${p.lines !== 1 ? 's' : ''}, `
        + `boxes of ${countWords(p.per_box)}`;
      out.push(`<tr><td>${esc(p.name)}</td><td>${esc(said)}</td>` +
        `<td class="n">${fmtQty(p.boxes)}</td><td>BOX</td><td class="note"></td></tr>`);
    }
    out.push('</tbody></table>');
  }
  out.push('</div>');
  return out.join('');
}

export { notesWithPurpose };
