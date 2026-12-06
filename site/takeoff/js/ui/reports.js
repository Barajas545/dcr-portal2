// reports.js — the Report Center, and every export that leaves the app.
//
// ONE ROW MODEL FEEDS EVERYTHING. collectRows() produces the flat list the CSV
// and the workbook are built from, and collectItems() produces the grouped
// model the printable reports use. Both apply the same filters and the same
// skips, so what the estimator sees on screen is what lands in the file.
//
// The column names, the type labels and the number formats below are the
// desktop app's, character for character. A takeoff exported from the web and
// one exported from the desktop have to line up in the same spreadsheet.
//
// A JOB OF SEVERAL TAKEOFFS (desktop 3.08) is reported one takeoff at a time:
// every report, table, export and closing band here is of the takeoff the web
// is in -- Main, this round (REPORT_TAKEOFF). That is THE seam (the desktop's
// _open_report): the rows are filtered (mainKeep, the reports' listsRow, the
// combos' values), never the counting model, which stays the whole job's --
// which drawing a sheet counts from, and a multi-sheet item's total, are
// every takeoff's. And every report says which takeoff it is of: its header,
// the Material List's title, the Report Center's title and note, the file
// names, the workbook's title and printed header. A job with only Main reads,
// names and writes exactly as before: no word, no name part, no byte.

import * as D from './dialogs.js';
import {
  notesWithPurpose, expandAssembly, assemblyTotal, reportQty, tilePatternLabel,
} from '../core/measure.js';
import { comparePageKeys, STANDALONE_PAGE } from '../core/takeoff-file.js';
import { writeWorkbook, cell } from '../core/xlsx.js';
import { CountingModel, valueLine } from '../core/counting.js';
import * as H from './report-html.js';
import { pyG, pyIntStr, pyRound, pyStrFloat } from '../core/pyformat.js';
import { itemCost, itemRate, rateForReport, finiteOrZero } from '../core/measure.js';
import {
  countedBoxOf, countedBoxPrice, boxPriceWords, nailIdentity, jobPoolPlan, isLaborCost,
} from '../core/framing-lines.js';
import { NON_TAKEOFF } from '../core/revisions.js';
import {
  WEB_TAKEOFF, inTakeoffList, hasOtherTakeoffs, takeoffListLabel, otherTakeoffs, otherTakeoffsWords,
} from '../core/takeoff-lists.js';

export const REPORTS = [
  ['estimate', 'Estimate Summary',
    'Everything in the project — Labor and Material sections, grouped and subtotaled'],
  ['mto', 'Material Takeoff',
    'Material items and associated materials only — the purchasing list'],
  ['matlist', 'Material List',
    'The printed list for the yard — banded by floor and room, with a Purpose column'],
  ['labor', 'Labor Estimate',
    'Labor items only — the scope you price labor from'],
  ['rollup', 'Quantity Summary',
    'Same-named quantities merged into one line each — quick totals'],
  ['windows', 'Window Schedule', 'Every window pin with mark and dimensions'],
  ['doors', 'Door Schedule', 'Every door pin with mark and dimensions'],
];

const SUBTITLES = {
  estimate: 'Complete estimate — labor and material',
  mto: 'Material takeoff — purchasing quantities',
  labor: 'Labor estimate — scope quantities',
  rollup: 'Merged quantities across the whole selection',
  windows: 'Window schedule',
  doors: 'Door schedule',
  matlist: '',
};

const TYPE_LABEL = {
  distance: 'Lineal', polyline: 'Lineal', area: 'Area', slope_area: 'Slope Area',
  grid: 'Grid', tile: 'Tile', count: 'Item', linear_count: 'Item',
  standalone: 'Item', window: 'Window', door: 'Door',
  // every pin by its own name (desktop _collect_items: mtype.capitalize())
  partition: 'Partition', header: 'Header',
};

/** desktop pin_prefix: where each kind of pin keeps its own fields. */
const PIN_PREFIX = { window: 'win_', door: 'door_', partition: 'part_', header: 'hdr_' };

/** Types that produce no export row of their own. Their materials still do. */
const NO_ROW_TYPES = new Set(['textnote', 'page_ref', 'pitch', 'ref_distance']);

/**
 * Types that are not yielded at all — not even their materials. A Group
 * holds items and is not one to buy; a reference distance is a reading.
 * (desktop TakeoffReportDialog._iter_measurements)
 */
const NEVER_YIELDED = new Set(['group', 'ref_distance']);

/**
 * The Measure ruler: a READING, not takeoff (desktop READING_TYPES). The
 * desktop's Report Center lists rulers only with "Include dimensions"
 * ticked — off by default — and so does this one, or the same job prices
 * differently on two screens. `filters.includeDims` false leaves them out;
 * absent keeps the plain File ▸ Export behaviour, which lists them (the
 * desktop's Takeoff Report does the same).
 */
const DIMENSION_TYPE = 'distance';
const listsDims = filters => filters.includeDims !== false;

// ── what counts ───────────────────────────────────────────────────────────
//
// A sheet can carry takeoff on several of its drawings and exactly ONE of
// them is in the totals. Every row below goes through the same filter the
// desktop's reports do (counted_filter), so a job prices the same in both
// programs: what is left out is listed at the end of the report, by sheet,
// drawing and quantity, and never silently dropped.

// ── which takeoff ─────────────────────────────────────────────────────────

/** The takeoff the reports are of: the one the web is in (Main, always,
 *  this round). */
const REPORT_TAKEOFF = WEB_TAKEOFF;

/**
 * counted_filter's keep(page, m) with the takeoff composed in (desktop
 * _takeoff_keep) -- for the report rows only. Its book, run and waiting are
 * handed on as they are: they answer WHY a piece of takeoff is not counted.
 * Composed here and nowhere else: folded into countedFilter itself, every
 * "not counted" reader would list another takeoff's work as takeoff on other
 * versions, and every total would lose it.
 */
function mainKeep(k) {
  return Object.assign((pg, m) => inTakeoffList(m, REPORT_TAKEOFF) && k(pg, m),
    { book: k.book, run: k.run, waiting: k.waiting });
}

/**
 * The takeoff the reports are of, in a job with other takeoffs: its name
 * (`label`), the others (`others`, otherTakeoffs) and their words; null in a
 * job with Main alone -- every title, name and sentence then as it always
 * was. Read once per entry (one store scan).
 */
export function reportTakeoff(project) {
  const md = project.metadata;
  if (!hasOtherTakeoffs(md, project.measurements)) return null;
  const others = otherTakeoffs(md, project.measurements, REPORT_TAKEOFF);
  return { label: takeoffListLabel(md, REPORT_TAKEOFF), others, words: otherTakeoffsWords(others) };
}

/** A file's name: the job's, then the takeoff's (the desktop's pattern
 *  "<base> - <takeoff>"), each made safe for a file name. */
function fileName(project, tl, ext) {
  return `${baseName(project)}${tl ? ` - ${safeName(tl.label)}` : ''}.${ext}`;
}

/** What an export with no rows says. */
function nothingWords(tl) {
  return tl
    ? `No measurements found in ${tl.label}. This job's other takeoffs — ${tl.words} — are worked on in the desktop app.`
    : 'No measurements found.';
}

/** The counting rule, asked of this project as it stands. JOB-WIDE: the
 *  whole store, every takeoff's -- never a Main-only store (only the rows
 *  the reports list are filtered). */
export function countingOf(project) {
  return new CountingModel({ metadata: project.metadata,
    measurements: project.measurements, pageCount: project.pageCount });
}

/**
 * The item as the totals see it: a multi-sheet item's total is re-added
 * from the runs that COUNT (desktop _counted_qty) — what the desktop's synced
 * master value holds — never a total that still carries a run the book left
 * out.
 */
function asCounted(model, pageIdx, m) {
  if (!(m.group_id && !m.group_child)) return m;
  const [q] = model.countedQty(pageIdx, m);
  return q === m.value ? m : { ...m, value: q };
}

/**
 * The Sheet cell: the sheet number, and the version of it the quantity was
 * traced on when that is not the sheet's own drawing (desktop _sheet_disp).
 */
function sheetDisp(model, pageLabel, pageIdx, m) {
  if (pageIdx < 0) return '—';
  const lbl = pageLabel(pageIdx);
  const rid = String(m.rev_id || '');
  return rid ? `${lbl} · ${model.revisionLabel(rid) || 'revision'}` : lbl;
}

// ── the flat row model ────────────────────────────────────────────────────

// The desktop's own formats in these descriptions (_collect_items, _collect):
// f"{x:g}" and f"{int(n):,}" -- Python's, so a .x5 tie rounds to even.
function g(v) { return pyG(Number(v) || 0); }
function commas(n) { return pyIntStr(Number(n) || 0, true); }

function tileBlurb(m) {
  let t = `${commas(m.tiles_needed || 0)} tiles ` +
    `(${g(m.tile_w_in ?? 12)}″×${g(m.tile_h_in ?? 12)}″ ` +
    `${tilePatternLabel(m.pattern || 'grid')}, +${g(m.waste_pct || 0)}% waste)`;
  if (m.boxes) t += ` · ${m.boxes} boxes`;
  return t;
}

function openingDims(m, kind) {
  const p = PIN_PREFIX[kind] || 'door_';
  const w = m[p + 'width'] || '', h = m[p + 'height'] || '';
  if (!w && !h) return '';
  return `${w} × ${h}`.replace(/^\s*×\s*|\s*×\s*$/g, '').trim();
}

/**
 * A header pin in the export (desktop _collect_items): the size the schedule
 * called and its span, not a width by a height.
 */
function headerDims(m) {
  const w = m.hdr_width || '';
  const sz = String(m.hdr_size || '').trim();
  return [sz && sz !== 'auto' ? sz : '', w ? `span ${w}` : ''].filter(Boolean).join(' ');
}

function joinDesc(...parts) {
  return parts.filter(Boolean).join('  ');
}

/** The description prefix a type carries into every report and export. */
function typePrefix(m) {
  switch (m.type) {
    case 'tile': return tileBlurb(m);
    case 'slope_area': return `pitch ${g(m.pitch ?? 4)}:12`;
    case 'linear_count': return `@ ${g(m.spacing_in ?? 12)}″ spacing`;
    // every pin's width × height (desktop _collect: the same words for all four)
    case 'window': case 'door': case 'partition': case 'header': return openingDims(m, m.type);
    case 'grid': return `${Number(m.cols) || 1}×${Number(m.rows) || 1} cells`;
    default: return '';
  }
}

/**
 * The flat rows behind CSV and the workbook's "All Items" sheet.
 *
 * @param {import('../core/project.js').Project} project
 * @param {(idx:number)=>string} pageLabel
 * @param {object} [filters] {floor, category, costType}
 */
export function collectRows(project, pageLabel, filters = {}) {
  const rows = [];
  const keys = Object.keys(project.measurements).sort(comparePageKeys);
  const model = countingOf(project);
  // (the takeoff the reports are of, composed into the rows' test only)
  const keep = mainKeep(model.countedFilter());

  for (const key of keys) {
    const pageIdx = Number(key);
    for (const m0 of project.measurements[key]) {
      // A version this sheet is not counted from: listed as not counted,
      // never in a total.
      if (!keep(pageIdx, m0)) continue;
      if (m0.group_child) continue;
      if (NEVER_YIELDED.has(m0.type)) continue;
      if (m0.type === DIMENSION_TYPE && !listsDims(filters)) continue;
      if (!passes(m0, filters)) continue;
      const m = asCounted(model, pageIdx, m0);
      const sheet = sheetDisp(model, pageLabel, pageIdx, m);

      const floor = m.floor_level || '';
      const cat = m.category || '';
      const sub = m.sub_category || '';
      const notes = notesWithPurpose(m);
      const name = m.name || m.label || '';
      // finite: a vertical pitch line's Infinity (the desktop's) is the 0 this
      // app stores for one, so its materials never total inf
      const parentVal = finiteOrZero(m.value);

      if (!NO_ROW_TYPES.has(m.type)) {
        const row = {
          ItemName: name,
          ItemDescription: notes,
          ItemFloorLevel: floor,
          ItemLocation: m.type === 'standalone' ? '—' : sheet,
          ItemCategory: cat,
          ItemSubCategory: sub,
          ItemCostType: isLaborCost(m.cost_type) ? 'Labor' : 'Material',
          ItemType: TYPE_LABEL[m.type] || '',
          ItemArea: null, ItemDistance: null, ItemCount: null,
          // an item priced negative or zero is no money (desktop
          // rate_for_report): its Unit Cost and Total Cost cells empty
          _rate: itemRate(m),
        };
        // Which numbers are Python floats in the desktop's export: every count
        // here (float(len(points)), float(qty), float(int(value)), 1.0); an
        // area or a distance is round(value, 4), the JSON's own int or float.
        const floats = new Set(['ItemCount']);
        if (pyFloatJson(m.value)) { floats.add('ItemArea'); floats.add('ItemDistance'); }
        PY_FLOATS.set(row, floats);
        switch (m.type) {
          case 'distance': case 'polyline':
            row.ItemDistance = round4(m.value); break;
          case 'area': case 'slope_area': case 'grid':
            row.ItemArea = round4(m.value); break;
          case 'tile':
            row.ItemArea = round4(m.value);
            row.ItemDescription = joinDesc(tileBlurb(m), notes);
            break;
          case 'count':
            row.ItemCount = (m.points || []).length; break;
          case 'standalone':
            row.ItemCount = Number(m.qty) || 0; break;
          case 'linear_count':
            row.ItemCount = Math.trunc(finiteOrZero(m.value));
            row.ItemDescription = joinDesc(`@ ${g(m.spacing_in ?? 12)}″ spacing`, notes);
            break;
          case 'window': case 'door': case 'partition': case 'header':
            // every pin is one (desktop _collect_items: 1.0), a header by its
            // size and span
            row.ItemCount = 1;
            row.ItemDescription = joinDesc(m.type === 'header' ? headerDims(m) : openingDims(m, m.type), notes);
            break;
          default: break;
        }
        if (row.ItemType) rows.push(row);
      }

      // Associated materials are emitted for EVERY measurement, outside the
      // type dispatch — a material hung off a text note still has to be bought.
      for (const ai of m.associated_items || []) {
        let desc = notesWithPurpose(ai);
        const bp = countedBoxPrice(ai);
        if (bp) {
          // a counted nail or screw line (desktop 3.09 _collect_items):
          // ItemUnitCost is per nail (the box price / the box size), so
          // ItemCount x ItemUnitCost = ItemTotalCost, this item's share of a
          // box; said in words, since no column is added
          desc = `${desc ? `${desc}; ` : ''}priced ${boxPriceWords(bp, countedBoxOf(ai))}: `
            + 'the unit cost is per piece and the total is this '
            + "item's share of a box (the job buys whole boxes)";
        }
        const row = {
          ItemName: ai.name || '',
          ItemDescription: desc,
          ItemFloorLevel: floor,
          ItemLocation: sheet,
          ItemCategory: ai.category || cat || '',
          ItemSubCategory: ai.sub_category || sub || '',
          ItemCostType: isLaborCost(ai.cost_type) ? 'Labor' : 'Material',
          ItemType: 'Material',
          ItemArea: null, ItemDistance: null,
          ItemCount: round4(assemblyTotal(ai, parentVal)),
          ParentItemName: name,
          _rate: finiteOrZero(ai.unit_cost),
          // a price per nail needs more than 4 places ($55 a box of 3,000 is
          // $0.018333 a nail)
          _ratePlaces: bp ? 6 : 4,
        };
        PY_FLOATS.set(row, new Set(materialCountIsFloat(ai, Number.isFinite(Number(m.value)) ? m.value : 0)
          ? ['ItemCount'] : []));
        rows.push(row);
      }
    }
  }

  // The pricing pass. The quantity is whichever column is truthy, in the order
  // Area → Distance → Count; a zero rate or zero quantity leaves both money
  // columns EMPTY rather than printing $0.00 into a bid.
  for (const r of rows) {
    const qty = r.ItemArea || r.ItemDistance || r.ItemCount || 0;
    const rate = r._rate || 0;
    const places = r._ratePlaces || 4;
    delete r._rate;
    delete r._ratePlaces;
    r.ItemUnitCost = rate ? pyRound(Number.isFinite(rate) ? rate : 0, places) : null;
    // desktop: round(qty * rate, 2) -- Python's round, a cent tie to even
    r.ItemTotalCost = (rate && qty) ? pyRound(qty * rate, 2) : null;
  }
  return rows;
}

/** desktop round(v, 4): the nearest double to the half-even 4-place decimal. */
function round4(v) {
  const n = Number(v);
  return pyRound(Number.isFinite(n) ? n : 0, 4);
}

/** f"{x:g}" as a number: six significant digits, half to even. */
function gNumber(x) {
  return Number(pyG(Number(x) || 0));
}

/**
 * The workbook's Takeoff-sheet quantity, rounded before it is written the
 * way the desktop's Takeoff sheet writes the same quantity (its 'Qty / Value'
 * column, _export_excel value_and_unit): an area or a length f"{v:.2f}", an
 * item on no sheet f"{qty:g}", a count, an array and a pin a whole number.
 * Under '0.00' and General, Excel then shows the desktop's own digits.
 */
function takeoffQtyCell(it) {
  switch (it.type) {
    case 'area': case 'slope_area': case 'grid': case 'tile':
    case 'distance': case 'polyline':
      return cell(pyRound(it.qty, 2), 'fixed2');
    case 'standalone':
      return cell(gNumber(it.qty), 'general');
    default:
      return cell(it.qty, 'general');
  }
}

// ── Python's int and float, for the CSV's text ────────────────────────────
//
// The desktop's csv.writer writes str() of each value, and a Python float
// reads '20.0' where String(20) reads '20'. Which columns of a row are
// floats there is kept beside the row (it is not a column): the money ones
// always are (round(rate, 4), round(qty * rate, 2)), and buildCsv asks
// PY_FLOATS for the rest.
const PY_FLOATS = new WeakMap();

/**
 * A JSON number as the desktop reads it: an int when it is whole -- which
 * is how this app writes a whole number -- else a float; missing is the
 * desktop's default 0.0, a float.
 */
function pyFloatJson(v) {
  return v === undefined || !Number.isInteger(v);
}

/**
 * Is a material's count a float in the desktop's export: round(_ai_total(ai,
 * m.get("value") or 0), 4), where _ai_total is the line's qty (ai.get("qty",
 * ai.get("qty_per", 0.0))) or qty times the parent's value -- an int only
 * when every number in it is.
 */
function materialCountIsFloat(ai, parentValue) {
  const qty = 'qty' in ai ? ai.qty : 'qty_per' in ai ? ai.qty_per : undefined;
  const mode = ai.qty_mode ?? (('qty_per' in ai && !('qty_mode' in ai)) ? 'per_unit' : 'total');
  if (mode === 'total') return pyFloatJson(qty);
  return pyFloatJson(qty) || pyFloatJson(parentValue || 0);
}

/**
 * A measurement's cost type as the reports know it: 'labor' ('labor' in any
 * capitalization, spaces trimmed: isLaborCost, the one rule), or 'material'
 * for anything else — as the CSV, the workbook and the items panel read it.
 * Never the file's own text: it ends up in the report's markup.
 */
export function costTypeOf(v) {
  return isLaborCost(v) ? 'labor' : 'material';
}

function passes(m, { floor, category, costType } = {}) {
  if (floor != null && (m.floor_level || '').trim() !== floor) return false;
  if (category != null && (m.category || '').trim() !== category) return false;
  if (costType && costType !== 'all' && costTypeOf(m.cost_type) !== costType) return false;
  return true;
}

// ── the grouped model behind the printable reports ────────────────────────

/**
 * One entry per item and per associated material, carrying everything a
 * report row needs. Text notes, callouts and child shapes never appear.
 */
export function collectItems(project, pageLabel, filters = {}) {
  const out = [];
  const keys = Object.keys(project.measurements).sort(comparePageKeys);
  const model = countingOf(project);
  const keep = mainKeep(model.countedFilter());

  for (const key of keys) {
    const pageIdx = Number(key);
    for (const m0 of project.measurements[key]) {
      if (!keep(pageIdx, m0)) continue;
      if (m0.group_child) continue;
      if (NO_ROW_TYPES.has(m0.type) || NEVER_YIELDED.has(m0.type)) continue;
      if (m0.type === DIMENSION_TYPE && !listsDims(filters)) continue;
      // An item a floor or trade filter does not match can still have lines
      // that do, by their own floor or trade: each such line is a row of its
      // own (desktop _collect's standalone_mat rows), boxed and charged as
      // the desktop does -- dropped with its item, a counted nail line on
      // another floor left whole boxes out of that floor's report.
      const itemPasses = passes(m0, filters);
      const linesOnly = !itemPasses && passes(m0, { costType: filters.costType });
      if (!itemPasses && !linesOnly) continue;
      const m = asCounted(model, pageIdx, m0);
      const sheet = sheetDisp(model, pageLabel, pageIdx, m);
      const q = reportQty(m);
      if (!q) continue;

      const parts = [];
      // The per-type prefix the CSV and the workbook already carry: the tile
      // blurb, the array spacing, the opening's dimensions, the roof pitch.
      // Without it the printed reports held less than the exports did.
      const prefix = typePrefix(m);
      if (prefix) parts.push(prefix);
      const nShapes = Number(m.group_count) || 1;
      if (nShapes > 1) parts.push(`${nShapes} shapes`);
      const sc = String(m.scale || '').trim();
      if (sc) parts.push(`${sc} scale`);

      // desktop _collect asks rate_for_report where the rate turns into
      // money, and puts its why-not in the row's notes: a price per sheet on
      // an area is no money, and the row says so ('not priced: $30.00 is per
      // SHT and this is measured in sq ft')
      const [rate, whyNot] = rateForReport(m);
      const ownNotes = notesWithPurpose(m);
      const entry = {
        kind: 'item',
        name: m.name || m.label || '',
        notes: whyNot ? (ownNotes ? `${ownNotes}; ${whyNot}` : whyNot) : ownNotes,
        // ...its own notes alone, for the Material List (the desktop's has no
        // Notes and no money; a yard sheet is not told what is not priced)
        ownNotes,
        purpose: String(m.purpose || '').trim(),
        // stripped, as the desktop's _collect strips them: a floor of
        // spaces is no floor ("(No Floor Level)"), and 'Level 1 ' is Level 1
        floor: String(m.floor_level || '').trim(),
        category: String(m.category || '').trim(),
        sub: String(m.sub_category || '').trim(),
        costType: costTypeOf(m.cost_type),
        type: m.type,
        typeLabel: TYPE_LABEL[m.type] || '',
        qty: q.qty,
        unit: q.unit,
        // desktop rate_for_report: a negative or zero price, or a price per
        // something this item is not measured in, is no rate (its Rate and
        // Total blank); a line keeps its own, a credit when negative
        rate,
        // its report quantity × rate (desktop _collect: qty * rate): a count
        // by its points, an array by its whole dots, a pin as one, a
        // standalone item by its typed quantity -- measure.js itemCost, which
        // the Items list's footer adds too
        cost: itemCost(m),
        sheet,
        detail: parts.join('  ·  '),
        // A crossed outline is flagged in the report rather than silently
        // totalled — the shoelace formula reads a bow-tie as near zero.
        selfIntersects: !!m.self_intersects,
        src: m0,
        materials: [],
      };

      entry.materials = lineEntries(m, entry, sheet);
      if (linesOnly) {
        for (const mat of entry.materials) {
          if (!passes({ floor_level: mat.floor, category: mat.category },
            { floor: filters.floor, category: filters.category })) continue;
          // a line's own row: no item type of its own (a window's line is
          // no window on the schedule), said as its item's material
          out.push({
            ...mat, type: 'material', typeLabel: 'Material',
            detail: `for ${H.rowName(entry)}`, standaloneMat: true, materials: [],
          });
        }
        continue;
      }
      out.push(entry);
    }
  }
  return out;
}

/**
 * An item's lines as the reports' entries (collectItems' `materials`), under
 * `entry`, its own entry (its name, floor, trade and Sub-group), on `sheet`.
 */
function lineEntries(m, entry, sheet) {
  return expandAssembly(m).map(line => ({
    kind: 'material',
    name: line.name || '',
    notes: notesWithPurpose(line),
    purpose: String(line.purpose || '').trim(),
    floor: String(line.floor_level || entry.floor || '').trim(),
    category: String(line.category || entry.category || '').trim(),
    sub: String(line.sub_category || entry.sub || '').trim(),
    costType: costTypeOf(line.cost_type),
    qty: line.total,
    unit: line.unit || 'each',
    rate: Number(line.unit_cost) || 0,
    cost: line.cost,
    sheet,
    parent: entry.name,
    // a COUNT of nails or screws (desktop round 4): the job's totals
    // buy it as boxes; its own row and every export keep the count
    boxOf: countedBoxOf(line),
    // ...and its price is the price of ONE BOX (desktop 3.09); `rate`
    // stays per nail, so qty x rate is the item's share of a box
    boxPrice: countedBoxPrice(line),
    // ...and what nail it is, whatever its name (desktop 3.10: the
    // job's boxes are pooled by it), on a counted line and on an older
    // item's own box line
    nail: (countedBoxOf(line) || String(line.unit || '').trim().toUpperCase() === 'BOX')
      ? nailIdentity(line) : '',
    // ...and its cost type as the file holds it, as the pool reads it
    poolCt: 'cost_type' in line ? line.cost_type : 'material',
  }));
}

/**
 * The Items list's footer money (ItemsPanel._updateFoot):
 * the Estimate Summary's GRAND TOTAL over `items` -- each item's own line
 * (itemCost) and its lines, a counted nail or screw line charged as the
 * whole boxes at the box price, pooled as the job pools them (poolPlanOf),
 * never its share of a box. The footer used to add the shares: $770 where
 * the Estimate said $813.00 for 100 nails out of a $45 box. `items`:
 * the measurements the list totals, as the totals see them (counted).
 * `model`: the counting model the list was built with, when it has one
 * (the Items panel's own, made in the same rebuild from this project), so
 * the footer does not make a second; without one, countingOf(project).
 */
export function footMoney(project, items, model = null) {
  const entries = [];
  for (const m of items) {
    if (!reportQty(m)) continue;
    const entry = {
      kind: 'item', name: m.name || m.label || '',
      floor: String(m.floor_level || '').trim(), category: String(m.category || '').trim(),
      sub: String(m.sub_category || '').trim(), costType: costTypeOf(m.cost_type),
      cost: itemCost(m), materials: [],
    };
    entry.materials = lineEntries(m, entry, '');
    entries.push(entry);
  }
  return H.grandMoney(entries, poolPlanOf(project, model));
}

// ── the job's nail boxes: which names share them ───────────────────────────

/**
 * Every counted nail and screw line of the takeoff the reports are of, as
 * the reports read them (desktop _job_lines): the pool's entries [name, box
 * size, count, box price, its own money, nail, cost type], over every
 * counted item whatever a report is filtered to. `model`: a counting model
 * of THIS project as it stands (see footMoney); countingOf(project) if none.
 */
export function jobLines(project, model = null) {
  model = model || countingOf(project);
  const keep = mainKeep(model.countedFilter());
  const out = [];
  const keys = Object.keys(project.measurements).map(Number).filter(Number.isInteger)
    .sort((a, b) => a - b);
  for (const pg of keys) {
    for (const m of project.measurements[pg] || []) {
      if (!m || typeof m !== 'object' || Array.isArray(m) || m.group_child
        || NON_TAKEOFF.has(m.type || '')) continue;
      if (!keep(pg, m)) continue;
      const pv = m.value || 0;
      for (const ai of Array.isArray(m.associated_items) ? m.associated_items : []) {
        const per = countedBoxOf(ai);
        if (!per) continue;
        const q = assemblyTotal(ai, pv);
        const rate = Number(ai.unit_cost || 0);
        if (!Number.isFinite(q) || Number.isNaN(rate)) continue;
        out.push(H.poolEntry({ name: ai.name, boxOf: per, qty: q, boxPrice: countedBoxPrice(ai),
          cost: q * rate, nail: nailIdentity(ai), poolCt: 'cost_type' in ai ? ai.cost_type : 'material' }));
      }
    }
  }
  return out;
}

/**
 * Which names of one nail share their boxes, decided ONCE over the job's
 * counted lines (desktop 3.10 _job_pool_plan): every report passes it, so
 * the Estimate, the Material Takeoff, the Material List, the Quantity
 * Summary and the workbook share the same boxes on the whole job and on
 * every floor. `model`: as jobLines.
 */
export function poolPlanOf(project, model = null) {
  return jobPoolPlan(jobLines(project, model));
}

// ── CSV ───────────────────────────────────────────────────────────────────

const CSV_COLUMNS = [
  'ItemName', 'ItemDescription', 'ItemFloorLevel', 'ItemLocation', 'ItemCategory',
  'ItemSubCategory', 'ItemCostType', 'ItemType', 'ItemArea', 'ItemDistance',
  'ItemCount', 'ItemUnitCost', 'ItemTotalCost',
];

function csvField(v, float = false) {
  if (v === null || v === undefined) return '';
  // A number as the desktop's csv.writer writes it: str() of its int or
  // float ('20' / '20.0', '1e-05'), so the two exports diff cleanly.
  const s = typeof v === 'number' && float ? pyStrFloat(v) : String(v);
  // Quote only when the field would otherwise break the row — matching
  // Python's csv.QUOTE_MINIMAL.
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Is this column of this row a Python float in the desktop's export? */
function csvFloat(r, k) {
  if (k === 'ItemUnitCost' || k === 'ItemTotalCost') return true;
  const f = PY_FLOATS.get(r);
  return f ? f.has(k) : false;
}

export function buildCsv(rows) {
  const lines = [CSV_COLUMNS.join(',')];
  for (const r of rows) {
    lines.push(CSV_COLUMNS.map(k => csvField(r[k], csvFloat(r, k))).join(','));
  }
  // \r\n line endings and a UTF-8 BOM, so Excel opens it without a wizard.
  return `﻿${lines.join('\r\n')}\r\n`;
}

export function exportCsv(project, pageLabel, filters = {}) {
  const rows = collectRows(project, pageLabel, filters);
  // The cells are the same whatever the takeoff, and there is no title line
  // (desktop R3-11): only the file's name says which takeoff it is.
  const tl = reportTakeoff(project);
  if (!rows.length) {
    D.alertDialog('Nothing to export', nothingWords(tl));
    return;
  }
  download(new Blob([buildCsv(rows)], { type: 'text/csv;charset=utf-8' }),
    fileName(project, tl, 'csv'));
}

// ── Excel ─────────────────────────────────────────────────────────────────

export async function exportWorkbook(project, pageLabel, filters = {}) {
  const items = collectItems(project, pageLabel, filters);
  const rows = collectRows(project, pageLabel, filters);
  const tl = reportTakeoff(project);
  if (!items.length && !rows.length) {
    await D.alertDialog('Nothing to export', nothingWords(tl));
    return;
  }
  const md = project.metadata;

  // Sheet 1 — Takeoff: every item, with its materials indented beneath it.
  const s1 = [];
  s1.push([cell(md.project_name || 'Takeoff', 'title', 7)]);
  s1.push([cell([md.internal_id_number, md.client_name, md.project_address]
    .filter(Boolean).join('   ·   '), 'subtitle', 7)]);
  s1.push([]);
  s1.push([
    cell('Item', 'header'), cell('Type', 'header'), cell('Floor', 'header'),
    cell('Category', 'header'), cell('Sheet', 'header'),
    cell('Qty', 'header'), cell('Unit', 'header'),
    cell('Unit Cost', 'header'), cell('Total', 'header'), cell('Notes', 'header'),
  ]);

  // A quantity is rounded before it is written, as the desktop's own Takeoff
  // sheet rounds the same quantity (takeoffQtyCell; a material's total
  // f"{x:g}"), so Excel shows the desktop's digits: a 3.125 ft run reads
  // 3.12 and 243.51724 sq ft reads 243.52, never Excel's own rounding of a
  // tie. A rate and a line's cost are written as they are (the user's rule:
  // a number written as a number stays a raw number). The GRAND TOTAL is the
  // Estimate Summary's own figure, to the cent (the estimator's decision
  // 2026-12-06): on a job priced in parts of a cent the raw cells above it
  // can add up to a cent more or less, and Excel showed $15.63 where the
  // Estimate printed $15.62.
  for (const it of items) {
    s1.push([
      it.name, it.typeLabel, it.floor, it.category, it.sheet,
      takeoffQtyCell(it), it.unit,
      cell(it.rate || null, 'money'), cell(it.cost || null, 'money'), it.notes,
    ]);
    for (const mat of it.materials) {
      s1.push([
        cell(`    ${mat.name}`, 'indent'), cell('Material', 'indent'),
        cell(mat.floor, 'indent'), cell(mat.category, 'indent'), cell(mat.sheet, 'indent'),
        cell(gNumber(mat.qty), 'general'), mat.unit,
        // a counted nail or screw line's price per nail, to its 6 places
        // ($0.018, never $0.02), its box price said in its Notes
        cell(mat.rate || null, mat.boxOf && mat.boxPrice ? 'money6' : 'money'),
        cell(mat.cost || null, 'money'),
        cell(H.countedPriceNote(mat), 'indent'),
      ]);
    }
  }
  // The job buys counted nails and screws by the WHOLE box (desktop 3.09):
  // the lines above carry each its count's share of a box, and this row the
  // rest of the boxes, so the Total cells above add up to the Estimate
  // Summary's GRAND TOTAL (to within a cent on a job of parts of a cent).
  const BOX_REST_NAME = 'Counted nails and screws: the rest of the whole boxes';
  const rest = H.wholeBoxRest(items, poolPlanOf(project));
  const restRow = rest && Math.abs(rest.money) > 0.004 ? rest : null;
  if (restRow) {
    s1.push([
      BOX_REST_NAME, '', '', '', '', '', '', '', cell(restRow.money, 'money'), restRow.said,
    ]);
  }
  s1.push([]);
  // A total prints its money whenever it is not zero to the cent, a credit
  // too (the estimator's decision 2026-12-05, "show the credit everywhere"),
  // here as on the Estimate Summary, whose GRAND TOTAL this is; a total of
  // exactly zero prints none. Its money is the Estimate's (H.grandMoney: the
  // LABOR and MATERIAL TOTALs as they print, added up -- the Items footer's).
  const grand = H.grandMoney(items, poolPlanOf(project));
  s1.push([
    cell('GRAND TOTAL', 'grand'), cell('', 'grand'), cell('', 'grand'),
    cell('', 'grand'), cell('', 'grand'), cell('', 'grand'), cell('', 'grand'),
    cell('', 'grand'), cell(H.moneyShows(grand) ? grand : null, 'moneyGrand'), cell('', 'grand'),
  ]);

  // Sheet 2 — Materials: one row per associated material.
  const s2 = [[
    cell('Parent Item', 'header'), cell('Material', 'header'),
    cell('Floor', 'header'), cell('Category', 'header'), cell('Sub-Category', 'header'),
    cell('Qty', 'header'), cell('Unit', 'header'),
    cell('Unit Cost', 'header'), cell('Total', 'header'), cell('Notes', 'header'),
  ]];
  let matTotal = 0;
  for (const it of items) {
    for (const mat of it.materials) {
      s2.push([
        mat.parent, mat.name, mat.floor, mat.category, mat.sub,
        // the desktop's Materials sheet: f"{rec['total']:g}"
        cell(gNumber(mat.qty), 'general'), mat.unit,
        cell(mat.rate || null, mat.boxOf && mat.boxPrice ? 'money6' : 'money'),
        cell(mat.cost || null, 'money'), H.countedPriceNote(mat),
      ]);
      matTotal += mat.cost;
    }
  }
  // ...and the rest of the whole boxes here too (every counted line is a
  // material line)
  if (restRow) {
    s2.push(['', BOX_REST_NAME, '', '', '', '', '', '', cell(restRow.money, 'money'), restRow.said]);
    matTotal += restRow.money;
  }
  if (s2.length > 1) {
    s2.push([]);
    s2.push([
      cell('TOTAL', 'grand'), cell('', 'grand'), cell('', 'grand'), cell('', 'grand'),
      cell('', 'grand'), cell('', 'grand'), cell('', 'grand'), cell('', 'grand'),
      cell(H.moneyShows(matTotal) ? matTotal : null, 'moneyGrand'), cell('', 'grand'),
    ]);
  }

  // Sheet 3 — All Items: the flat model, for anyone doing their own analysis.
  // Its numbers are already the export's -- the desktop's own All Items
  // numbers (round(v, 4), round(rate, 4), round(qty * rate, 2)) -- and a
  // quantity is under General, as the desktop's is: '20' bare, '3.125' to its
  // places. The money shows its own places too (round(rate, 4) as $0.125).
  const s3 = [CSV_COLUMNS.map(c => cell(c, 'header'))];
  for (const r of rows) {
    s3.push(CSV_COLUMNS.map(k => {
      const v = r[k];
      if (v === null || v === undefined) return '';
      if (k === 'ItemTotalCost') return cell(v, 'money');
      // (a counted nail line's price per nail has up to 6 places: shown to them)
      if (k === 'ItemUnitCost') return cell(v, pyRound(v, 4) === v ? 'money4' : 'money6');
      if (typeof v === 'number') return cell(v, 'general');
      return v;
    }));
  }

  // The takeoff it is of, in the workbook's own title and every sheet's
  // printed header (the desktop's wb.properties.title and oddHeader): no
  // cell, row or column is added, so nothing pointed at the cells shifts.
  const blob = writeWorkbook([
    { name: 'Takeoff', rows: s1, cols: [34, 12, 14, 18, 12, 11, 8, 11, 12, 40], freeze: 4 },
    { name: 'Materials', rows: s2, cols: [30, 30, 14, 18, 16, 11, 8, 11, 12, 34], freeze: 1 },
    { name: 'All Items', rows: s3, cols: [30, 40, 14, 12, 18, 16, 11, 11, 11, 11, 11, 11, 12], freeze: 1 },
  ], tl ? { title: `Takeoff: ${tl.label}`, header: `Takeoff: ${tl.label}` } : null);
  download(blob, fileName(project, tl, 'xlsx'));
}

// ── the Report Center ─────────────────────────────────────────────────────

export async function openReportCenter(project, pageLabel) {
  const floors = distinct(project, 'floor_level');
  const cats = distinct(project, 'category');
  const tl = reportTakeoff(project);

  await D.showDialog(close => {
    const body = D.el('div');
    const layout = D.el('div');
    layout.style.cssText = 'display:grid;grid-template-columns:250px 1fr;gap:14px;min-height:56vh';

    // Left: the report list.
    const list = D.el('div');
    list.style.cssText = 'border:1px solid #2c2c2c;border-radius:6px;overflow:auto';
    let selected = 'estimate';
    const rebuildList = () => {
      list.textContent = '';
      for (const [key, label, tip] of REPORTS) {
        const b = document.createElement('button');
        b.style.cssText =
          'display:block;width:100%;text-align:left;border:0;padding:9px 11px;cursor:pointer;' +
          `background:${key === selected ? 'var(--select)' : 'transparent'};` +
          'color:var(--text);font:inherit;font-size:12.5px';
        b.textContent = label;
        b.title = tip;
        b.addEventListener('click', () => { selected = key; rebuildList(); preview(); });
        list.appendChild(b);
      }
    };

    // Right: options and a live preview.
    const right = D.el('div');
    right.style.cssText = 'display:flex;flex-direction:column;gap:10px;min-width:0';

    const opts = D.el('div');
    opts.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;align-items:center';
    const floorSel = D.select([[' ALL', 'All Floors'],
      ...floors.map(f => [f, f || '(No Floor Level)'])], ' ALL');
    const tradeSel = D.select([[' ALL', 'All Trades'],
      ...cats.map(c => [c, c || '(Uncategorized)'])], ' ALL');
    const groupSel = D.select([['ft', 'Group: Floor → Trade'], ['tf', 'Group: Trade → Floor']], 'ft');
    for (const s of [floorSel, tradeSel, groupSel]) s.className = 'tb-select';
    const checks = {};
    const addCheck = (key, label, on) => {
      const l = D.el('label');
      l.style.cssText = 'display:flex;gap:4px;align-items:center;font-size:11.5px;color:#bdbdbd';
      const c = D.input('', 'checkbox');
      c.checked = on;
      c.addEventListener('change', preview);
      checks[key] = c;
      l.append(c, D.el('span', null, label));
      opts.appendChild(l);
    };
    opts.append(floorSel, tradeSel, groupSel);
    addCheck('notes', 'Notes', true);
    addCheck('sheets', 'Sheet refs', true);
    addCheck('mats', 'Materials', true);
    addCheck('subs', 'Subtotals', true);
    addCheck('costs', 'Costs ($)', true);
    addCheck('totalsOnly', 'Totals only', false);
    // Off, as on the desktop: a Measure reading is a ruler, not takeoff.
    // The count is on the label — the one place that says how much is left
    // out.
    let nDims = 0;
    for (const [, m] of project.allItems()) if (m.type === DIMENSION_TYPE) nDims += 1;
    addCheck('dims', `Include dimensions${nDims ? ` (${nDims})` : ''}`, false);
    checks.dims.parentElement.title = 'Readings from the Measure tool. They are rulers, not '
      + 'takeoff items: no name, no trade, no price. Reports and exports leave them out; '
      + 'tick this to list them anyway.';
    for (const s of [floorSel, tradeSel, groupSel]) s.addEventListener('change', preview);
    right.appendChild(opts);

    if (tl) {
      // Which takeoff these reports are of, above the preview: the others
      // are in none of them.
      const note = D.el('div', 'takeoff-note', `This is the takeoff ${tl.label}. This job also has `
        + `${tl.words}, worked on in the desktop app — ${tl.others.length === 1 ? 'it is' : 'they are'} `
        + 'in none of these reports.');
      note.style.cssText = 'font-size:11.5px;line-height:1.4;color:#bdbdbd;overflow-wrap:anywhere';
      right.appendChild(note);
    }

    const frame = D.el('div');
    frame.style.cssText =
      'flex:1;overflow:auto;background:#fff;color:#111;border-radius:6px;padding:18px;min-height:0';
    right.appendChild(frame);

    let lastHtml = '';
    function preview() {
      const filters = {
        floor: floorSel.value === ' ALL' ? null : floorSel.value,
        category: tradeSel.value === ' ALL' ? null : tradeSel.value,
        includeDims: checks.dims.checked,
      };
      const options = {
        groupBy: groupSel.value,
        notes: checks.notes.checked,
        sheets: checks.sheets.checked,
        materials: checks.mats.checked,
        subtotals: checks.subs.checked,
        costs: checks.costs.checked,
        totalsOnly: checks.totalsOnly.checked,
      };
      lastHtml = buildReportHtml(project, pageLabel, selected, filters, options);
      frame.innerHTML = lastHtml;
    }

    layout.append(list, right);
    body.appendChild(layout);
    rebuildList();
    preview();

    // The print window's title is the name the browser's Save as PDF offers
    // (the desktop's _export_pdf: "<job> - <takeoff> - <report>.pdf").
    const printTitle = () => (tl
      ? `${baseName(project)} - ${safeName(tl.label)} - `
        + `${(REPORTS.find(r => r[0] === selected) || [])[1] || 'Report'}`
      : 'Takeoff Report');
    return D.dlg({
      title: tl ? `Report Center — ${tl.label}` : 'Report Center',
      wide: true,
      body,
      buttons: [
        D.button('Print / PDF', '', () => printHtml(lastHtml, printTitle())),
        D.button('Export CSV', '', () => exportCsv(project, pageLabel,
          { includeDims: checks.dims.checked })),
        D.button('Export Excel', '', () => exportWorkbook(project, pageLabel,
          { includeDims: checks.dims.checked })),
        D.button('Close', 'primary', () => close(true)),
      ],
    });
  });
}

/**
 * The Report Center's Floor or Trade choices. The trades also hold the
 * lines' own (desktop ReportCenterDialog: `ai.category or ct` of every
 * item's lines), since a line is reported under its own trade: an SDS screw
 * line filed under Hardware on a Framing floor makes a Hardware report.
 */
export function distinct(project, field) {
  const seen = new Set();
  for (const [, m] of project.allItems()) {
    if (m.group_child) continue;
    // the floors and trades of the takeoff the reports are of
    if (!inTakeoffList(m, REPORT_TAKEOFF)) continue;
    seen.add(String(m[field] || '').trim());
    if (field !== 'category') continue;
    if (NO_ROW_TYPES.has(m.type) || NEVER_YIELDED.has(m.type) || m.type === DIMENSION_TYPE) continue;
    for (const ai of Array.isArray(m.associated_items) ? m.associated_items : []) {
      if (ai && typeof ai === 'object') seen.add(String(ai.category || m.category || '').trim());
    }
  }
  return [...seen].sort((a, b) => (a === '') - (b === '') || a.localeCompare(b));
}

// ── report HTML ───────────────────────────────────────────────────────────

/**
 * The rows a purchasing or labor document is made of.
 *
 * THE COST TYPE IS NOT A FILTER ON THE PARENT. An estimator hangs labor off a
 * measured material item — "Ext Wall, 1,240 sq ft" carrying "Framing labor,
 * 0.35 hr/sf" — which is the ordinary way this app is used. Filtering parents
 * by cost type dropped that item and its labor line with it, so the Labor
 * Estimate came out EMPTY on exactly the projects it exists for.
 *
 * So: keep parents of the wanted type, and PROMOTE every matching material to
 * a row of its own under its OWN floor and trade. A purchasing list has to
 * total studs and sheets, not the square feet of the wall they go into.
 */
function flattenFor(items, wantType) {
  const out = [];
  for (const it of items) {
    if (it.costType === wantType) out.push({ ...it, materials: [] });
    for (const mat of it.materials) {
      if (mat.costType !== wantType) continue;
      out.push({
        ...mat,
        type: it.type,
        typeLabel: 'Material',
        detail: `for ${H.rowName(it)}`,
        standaloneMat: true,
        materials: [],
      });
    }
  }
  return out;
}

export function buildReportHtml(project, pageLabel, key, filters, options) {
  const html = buildReportBody(project, pageLabel, key, filters, options);
  const model = countingOf(project);
  // The takeoff the reports are of, in the closing band and tables too:
  // another takeoff's work on another version is not this report's to list.
  const listsRow = m => inTakeoffList(m, REPORT_TAKEOFF)
    && (m.type !== DIMENSION_TYPE || listsDims(filters || {}));
  const band = versionsLine(model, pageLabel, listsRow);
  const tail = notCountedHtml(model, pageLabel, listsRow);
  let out = html;
  // Function replacers: a sheet number holding '$&' must not be read as a
  // replacement pattern.
  if (band) out = out.replace(/(<p class="meta">[\s\S]*?<\/p>)/, hit => hit + band);
  if (tail) out = out.replace(/<\/div>\s*$/, () => `${tail}</div>`);
  return out;
}

/**
 * One sentence naming every sheet priced from a revision, and how much is
 * left out (desktop ReportCenterDialog._versions_line). A total nobody can
 * trace is a total nobody can defend.
 */
export function versionsLine(model, pageLabel, listsRow = () => true) {
  const book = model.countedBook(listsRow);
  const wait = model.waitingBook(listsRow);
  // EVERY sheet counted from a revision, not only those holding takeoff on
  // another drawing too: since 3.05 the first takeoff books the drawing it
  // is traced on, and those sheets were missing from the line.
  const from = model.countedFrom(listsRow);
  if (!book.length && !wait.length && !from.length) return '';
  const bits = from
    .map(([pg, rid]) => `${pageLabel(pg)} · ${model.revisionLabel(rid) || 'a revision'}`);
  let nLeft = 0;
  for (const [, , left] of book) for (const v of left.values()) nLeft += v.length;
  let txt = '';
  if (bits.length) txt += `Counted from: ${bits.join(',  ')}. `;
  if (nLeft) {
    txt += `${nLeft} item${nLeft === 1 ? '' : 's'} on other versions of ${book.length} sheet`
      + `${book.length === 1 ? '' : 's'} ${nLeft === 1 ? 'is' : 'are'} not in these totals — `
      + 'listed at the end. ';
  }
  if (wait.length) {
    txt += `${wait.length} item${wait.length === 1 ? '' : 's'} `
      + `${wait.length === 1 ? 'waits' : 'wait'} on revision pages that are no drawing of any `
      + 'sheet now, counted nowhere — listed at the end.';
  }
  txt = txt.trim();
  return `<p style="font-size:11px;color:#8a5a12;background:#fdf3e0;padding:4px 6px;margin-top:2px">${H.esc(txt)}</p>`;
}

/**
 * The closing tables: every quantity that left the bid, and why — the work
 * on the other versions of a sheet, and the work waiting on pages that are
 * no drawing of any sheet now (desktop _not_counted_html).
 */
export function notCountedHtml(model, pageLabel, listsRow = () => true) {
  const rows = [];
  for (const [pg, , left] of model.countedBook(listsRow)) {
    for (const [rid, items] of left) {
      const nm = rid ? (model.revisionLabel(rid) || 'a revision') : "the sheet's own drawing";
      for (const m of items) {
        let what = m.name || m.label || '(unnamed)';
        if (m.group_child) what += ` (run ${m.shape_no ?? '?'} of ${m.group_count ?? '?'})`;
        rows.push([pageLabel(pg), nm, what, valueLine(m)]);
      }
    }
  }
  const tableHead = cols => '<table style="margin-top:4px"><thead><tr>'
    + cols.map((c, i) => `<th${i === cols.length - 1 ? ' class="n"' : ''}>${H.esc(c)}</th>`).join('')
    + '</tr></thead><tbody>';
  const body = r => `<tr>${r.map((c, i) => `<td${i === r.length - 1 ? ' class="n"' : ''}>${H.esc(c)}</td>`).join('')}</tr>`;
  let out = '';
  if (rows.length) {
    out += '<h3 style="color:#8a6d2a;margin-top:16px">Not counted — takeoff on other versions of these sheets</h3>'
      + '<p class="note">Every sheet is priced from one of its drawings. This is the work on the others: '
      + 'kept, not deleted, and not in the totals above. Count this version, on the version bar, is '
      + 'where that changes.</p>'
      + tableHead(['Sheet', 'Version', 'Item', 'Quantity']) + rows.map(body).join('') + '</tbody></table>';
  }
  const wait = model.waitingBook(listsRow);
  if (wait.length) {
    out += '<h3 style="color:#8a6d2a;margin-top:16px">Not counted — waiting: takeoff on pages that are no drawing of any sheet now</h3>'
      + '<p class="note">Traced on revision pages that were un-paired from the sheet they were filed '
      + 'under, or whose revision was removed. Kept, not deleted, and counted nowhere: pair each page '
      + 'again in the desktop app — its takeoff goes with it.</p>'
      + tableHead(['Filed under', 'Where its page is', 'Item', 'Quantity'])
      + wait.map(([pg, m, why]) => body([pageLabel(pg), why, m.name || m.label || '(unnamed)', valueLine(m)])).join('')
      + '</tbody></table>';
  }
  return out;
}

function buildReportBody(project, pageLabel, key, filters, options) {
  const md = project.metadata;
  const title = (REPORTS.find(r => r[0] === key) || [])[1] || 'Report';
  const tl = reportTakeoff(project);
  const takeoffName = tl ? tl.label : null;

  // Always collect everything; the cost split happens after the materials have
  // been promoted, never before.
  const all = collectItems(project, pageLabel, { ...filters, costType: 'all' });
  // which names of one nail share boxes: the job's, whatever the filters
  const plan = poolPlanOf(project);

  if (key === 'matlist') {
    // the filters' own words, as the desktop's combos read them: a list of
    // one floor or trade boxes only ITS nails (desktop 3.09)
    const filtered = [];
    if (filters && filters.floor != null) filtered.push(filters.floor || '(No Floor Level)');
    if (filters && filters.category != null) filtered.push(filters.category || '(Uncategorized)');
    // With Materials unticked the list is the material ROWS alone -- items,
    // and lines reported on their own -- not the lines under the items
    // (desktop _matlist_html's inc_mats)
    const rows = options && options.materials === false
      ? all.filter(e => e.costType === 'material').map(e => ({ ...e, materials: [] }))
      : flattenFor(all, 'material');
    return H.matListHtml(md, rows, options, takeoffName, filtered, plan);
  }

  const head = H.docHeader(md, title, SUBTITLES[key], takeoffName);
  const items = key === 'mto' ? flattenFor(all, 'material')
    : key === 'labor' ? flattenFor(all, 'labor')
    : all;

  if (!items.length) {
    return `${head}<p style="color:#6a7480"><i>${takeoffName
      ? `Nothing in ${H.esc(takeoffName)} matches the current filters.`
      : 'Nothing matches the current filters.'}</i></p></div>`;
  }
  if (key === 'windows') return head + H.scheduleHtml(items, 'window');
  if (key === 'doors') return head + H.scheduleHtml(items, 'door');
  if (key === 'rollup') return head + H.rollupHtml(items, options, plan);
  // The promoted lists already hold their materials as rows, so the nesting
  // pass must not run again over them.
  const opts = (key === 'mto' || key === 'labor')
    ? { ...options, materials: false, plan } : { ...options, plan };
  return head + H.groupedHtml(items, opts);
}

function printHtml(html, title = 'Takeoff Report') {
  const w = window.open('', '_blank');
  if (!w) {
    D.alertDialog('Popup blocked',
      'The print window could not open. Allow popups for this site and try again.');
    return;
  }
  w.document.write('<!doctype html><html><head><meta charset="utf-8">' +
    `<title>${H.esc(title)}</title></head><body>` + html + '</body></html>');
  w.document.close();
  // Give the styles a beat to apply before the print dialog measures the page.
  w.addEventListener('load', () => setTimeout(() => w.print(), 120));
}

// ── shared ────────────────────────────────────────────────────────────────

function baseName(project) {
  const n = (project.metadata.project_name || '').trim() || 'Takeoff';
  return safeName(n);
}

/** A name made safe for a file name: what Windows refuses, as one '_'. */
function safeName(n) {
  return String(n).replace(/[<>:"/\\|?*]+/g, '_');
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export { STANDALONE_PAGE };
