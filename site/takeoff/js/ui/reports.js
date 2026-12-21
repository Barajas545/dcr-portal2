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
import { savedCompany } from './settings.js';
import {
  notesWithPurpose, expandAssembly, assemblyTotal, reportQty, tilePatternLabel,
} from '../core/measure.js';
import { comparePageKeys, STANDALONE_PAGE } from '../core/takeoff-file.js';
import { writeWorkbook, cell } from '../core/xlsx.js';
import { CountingModel, valueLine } from '../core/counting.js';
import * as H from './report-html.js';
import { pyFixed, pyG, pyIntStr, pyRound, pyStrFloat } from '../core/pyformat.js';
import { itemCost, itemRate, rateForReport, finiteOrZero } from '../core/measure.js';
import {
  countedBoxOf, countedBoxPrice, boxPriceWords, nailIdentity, jobPoolPlan, isLaborCost,
} from '../core/framing-lines.js';
import { NON_TAKEOFF } from '../core/revisions.js';
import { classStrip, cmpCodePoints } from '../core/classify.js';
import {
  WEB_TAKEOFF, inTakeoffList, hasOtherTakeoffs, takeoffListLabel, otherTakeoffs, otherTakeoffsWords, idStr,
} from '../core/takeoff-lists.js';
import {
  workAreaStore, workAreaKeep, workAreaOf, areaReportName, offersAreaGrouping,
} from '../core/work-areas.js';

export const REPORTS = [
  ['estimate', 'Estimate Summary',
    'Everything in the project — Labor and Material sections, grouped and subtotaled'],
  ['mto', 'Material Takeoff',
    'Material items and associated materials only — the purchasing list'],
  ['matlist', 'Material List',
    'The printed list for the yard — banded by floor and room, with a Purpose column and your letterhead'],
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
 * absent lists them, for the callers that read rows rather than write a
 * file. Reports > Export CSV… and Export Excel… write the Report Center's
 * default file (exportFilters): the desktop reaches its CSV and workbook
 * only through the Report Center's Data Tables, with that tick.
 */
const DIMENSION_TYPE = 'distance';
const listsDims = filters => filters.includeDims !== false;

/** An export's filters: a call that does not say whether rulers are in
 *  (Reports > Export CSV… / Export Excel…, which hand none) gets the Report
 *  Center's default, "Include dimensions" off -- REPORT_OPTIONS 'dims' --
 *  so its file, and its GRAND TOTAL, are the Estimate's (v37 review MP-1). */
const exportFilters = filters => ({ includeDims: false, ...filters });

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

// ── which work area (desktop 3.11, v37 R6b) ───────────────────────────────
//
// A WORK AREA's report (desktop _open_report(area_id)): the area's store --
// its takeoff's items and marks filed in it, the same objects -- the counted
// test with the area composed in (workAreaKeep), and the area's name
// ("Work area Stairs") in every title, header and file name. It is handed to
// every function here as a report view of the project (workAreaReport):
// its `measurements` are the area's store, its counting model the whole
// job's (which drawing a sheet counts from is every takeoff's and every
// area's), and its nail boxes pooled over the area's own lines, as the
// desktop's dialog pools them over the store it is handed.

/** The project the reports' counting model is of: the whole job, also when
 *  a report is of one area. */
function wholeOf(project) {
  return project.reportWhole || project;
}

/** The store of the takeoff the reports are of: its items and the shared
 *  marks, the same objects (desktop takeoff_store("")). */
function takeoffStore(project) {
  const out = {};
  for (const [k, lst] of Object.entries(project.measurements || {})) {
    out[k] = Array.isArray(lst) ? lst.filter(m => inTakeoffList(m, REPORT_TAKEOFF)) : lst;
  }
  return out;
}

/**
 * The report view of ONE work area of the takeoff the reports are of:
 * {metadata, pageCount, measurements (the area's store), allItems(),
 * reportWhole (the project), reportArea {id, label, name}} -- what every
 * report, table and export here reads in place of the project.
 * (desktop _open_report: work_area_store, _work_area_keep, takeoff_name)
 */
export function workAreaReport(project, areaId, label) {
  const whole = wholeOf(project);
  const aid = idStr(areaId);
  const md = whole.metadata;
  const store = workAreaStore(takeoffStore(whole), aid);
  const many = hasOtherTakeoffs(md, whole.measurements);
  return {
    metadata: md,
    pageCount: whole.pageCount,
    measurements: store,
    *allItems() {
      for (const key of Object.keys(store).sort(comparePageKeys)) {
        for (const it of store[key] || []) yield [Number(key), it];
      }
    },
    reportWhole: whole,
    reportArea: { id: aid, label: String(label || ''), name: areaReportName(label, many ? takeoffListLabel(md, REPORT_TAKEOFF) : null) },
  };
}

/** counted_filter's keep with the takeoff composed in (mainKeep) and, in a
 *  work area's report, the area (desktop _work_area_keep). */
function reportKeep(project, k) {
  const main = mainKeep(k);
  return project.reportArea ? workAreaKeep(main, project.reportArea.id) : main;
}

/** Does this report offer "Group: Work Area → Trade" (`names` = {area id:
 *  name} of the job's areas, null with none): the takeoff's store has work
 *  in one of them. Never in an area's own report (the desktop hands that
 *  one no names). */
export function offersAreaGroupBy(project, names) {
  if (project.reportArea || !names) return false;
  return offersAreaGrouping(takeoffStore(project), names);
}

/**
 * The takeoff the reports are of, in a job with other takeoffs: its name
 * (`label`), the others (`others`, otherTakeoffs) and their words; null in a
 * job with Main alone -- every title, name and sentence then as it always
 * was. Read once per entry (one store scan). In a work area's report, the
 * area's name ("Work area Stairs", the takeoff's before it in a job of
 * several) and `area` -- no others: the report is of the area alone.
 */
export function reportTakeoff(project) {
  if (project.reportArea) {
    return { label: project.reportArea.name, others: [], words: '', area: project.reportArea };
  }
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
  if (tl && tl.area) return `No measurements found in ${tl.label}.`;
  return tl
    ? `No measurements found in ${tl.label}. This job's other takeoffs — ${tl.words} — are worked on in the desktop app.`
    : 'No measurements found.';
}

/** The counting rule, asked of this project as it stands. JOB-WIDE: the
 *  whole store, every takeoff's -- never a Main-only store (only the rows
 *  the reports list are filtered). */
export function countingOf(project) {
  const w = wholeOf(project);
  return new CountingModel({ metadata: w.metadata,
    measurements: w.measurements, pageCount: w.pageCount });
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
  return dimsSides(`${w} × ${h}`);
}

/**
 * "W × H" without a × left at either end, as /^\s*×\s*|\s*×\s*$/g then
 * trim() did -- in one pass: that regex's second half was tried again from
 * every place in a long run of spaces typed into a width (Portal 2's v37
 * review SEC37-L2). trim() strips exactly what \s matches.
 */
function dimsSides(s) {
  let t = s.replace(/^\s*×\s*/, '').trimEnd();
  if (t.endsWith('×')) t = t.slice(0, -1);
  return t.trim();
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

/** Python's str.strip(" ×"): spaces and multiplication signs off both ends. */
function stripSpaceTimes(s) {
  let a = 0;
  let b = s.length;
  while (a < b && (s[a] === ' ' || s[a] === '×')) a += 1;
  while (b > a && (s[b - 1] === ' ' || s[b - 1] === '×')) b -= 1;
  return s.slice(a, b);
}

/** A pin's field as Python's f-string writes it ('' when it is not there). */
function pinField(m, key) {
  const v = m[key];
  return v === undefined ? '' : v === null ? 'None' : String(v);
}

/**
 * An item's Notes cell on the printed reports (desktop ReportCenterDialog.
 * _collect), each piece in front of the last: its scale, "total of 3
 * shapes", what its type says -- the tile blurb, "pitch 6:12", '@ 16"
 * spacing' (a straight quote, as the Report Center prints it; the CSV
 * keeps its ″), a pin's "3-0 × 4-0" -- then its own notes (purpose first),
 * and after them "; " and why it is not priced. A grid says nothing of its
 * cells (the desktop does not).
 */
function reportNotesOf(m, whyNot) {
  let notes = notesWithPurpose(m);
  const lead = w => { notes = w + (notes ? ` · ${notes}` : ''); };
  switch (m.type) {
    case 'tile': lead(tileBlurb(m)); break;
    case 'slope_area': lead(`pitch ${g(m.pitch ?? 0)}:12`); break;
    case 'linear_count': lead(`@ ${g(m.spacing_in ?? 12)}" spacing`); break;
    case 'window': case 'door': case 'partition': case 'header': {
      const p = PIN_PREFIX[m.type];
      const dims = stripSpaceTimes(`${pinField(m, `${p}width`)} × ${pinField(m, `${p}height`)}`);
      if (dims) lead(dims);
      break;
    }
    default: break;
  }
  const nShapes = m.group_count ?? 1;
  if (nShapes > 1) lead(`total of ${nShapes} shapes`);
  const sc = classStrip(m.scale || '');
  if (sc) lead(`${sc} scale`);
  if (whyNot) notes = notes ? `${notes}; ${whyNot}` : whyNot;
  return notes;
}

/**
 * The window or door schedule's rows (desktop _collect's srow): every pin
 * of that kind on the report's floor and trade -- its Pin #, mark, width,
 * height, sheet, floor and its own notes (purpose first; nothing of its
 * size or its price). `entries`: collectItems' rows.
 */
function scheduleRows(entries, kind) {
  const p = PIN_PREFIX[kind];
  return entries.filter(e => e.kind === 'item' && !e.standaloneMat && e.type === kind).map(e => {
    const m = e.src || {};
    return { seq: m[`${p}seq`] ?? 0, mark: pinField(m, `${p}number`), w: pinField(m, `${p}width`),
      h: pinField(m, `${p}height`), sheet: e.sheet, floor: e.floor, notes: e.ownNotes };
  });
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
  const keep = reportKeep(project, model.countedFilter());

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

/**
 * Does `m` (an item, or a line as {floor_level, category}) pass a floor,
 * trade and cost filter? THE one test: the reports' rows (collectItems,
 * collectRows) and the Items list (its rows and its footer) ask it, so a
 * floor the list is filtered to is the floor the Estimate is filtered to.
 * `floor` / `category`: null or undefined is no filter, '' is the blank
 * one; compared with the stored value stripped as Python strips it
 * (classStrip -- desktop _collect: (m.get("floor_level") or "").strip()).
 * `costType`: 'labor' or 'material' (isLaborCost, the one rule); 'all',
 * '' or none is no filter.
 */
export function filterPasses(m, { floor, category, costType } = {}) {
  if (floor != null && classStrip(m.floor_level) !== floor) return false;
  if (category != null && classStrip(m.category) !== category) return false;
  if (costType && costType !== 'all' && costTypeOf(m.cost_type) !== costType) return false;
  return true;
}
const passes = filterPasses;

/**
 * An item a floor or trade filter does not match can still have lines that
 * do, by their own floor or trade: each such line is a row of its own
 * (desktop _collect's standalone_mat rows), boxed and charged as the
 * desktop does. `entry`: the item's report entry with its `materials`
 * (lineEntries); `filters` the report's. The rows, in line order.
 */
function linesFiledHere(entry, filters) {
  const out = [];
  for (const mat of entry.materials) {
    if (!passes({ floor_level: mat.floor, category: mat.category },
      { floor: filters.floor, category: filters.category })) continue;
    // a line's own row: no item type of its own (a window's line is
    // no window on the schedule), said as its item's material
    out.push({
      ...mat, type: 'material', typeLabel: 'Material',
      ofName: H.rowName(entry), standaloneMat: true, materials: [],
    });
  }
  return out;
}

/**
 * Is `m0` no row of the grouped reports at all, nor are its lines: a child
 * shape (its master is the row), a note, a callout, a pitch, a Group, a
 * reference distance -- and a Measure ruler unless the filters list them.
 */
function noReportRow(m0, filters) {
  return !!m0.group_child || NO_ROW_TYPES.has(m0.type) || NEVER_YIELDED.has(m0.type)
    || (m0.type === DIMENSION_TYPE && !listsDims(filters));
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
  const keep = reportKeep(project, model.countedFilter());

  for (const key of keys) {
    const pageIdx = Number(key);
    for (const m0 of project.measurements[key]) {
      if (!keep(pageIdx, m0)) continue;
      if (noReportRow(m0, filters)) continue;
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
        // ...and the printed reports' Notes cell, the desktop's words: what
        // the type says ('@ 16" spacing', 'pitch 6:12', the tile blurb, a
        // pin's size), the shapes, the scale, then its own notes and why it
        // is not priced (desktop _collect)
        reportNotes: reportNotesOf(m, whyNot),
        // ...its own notes alone, for the Material List (the desktop's has no
        // Notes and no money; a yard sheet is not told what is not priced)
        ownNotes,
        // (desktop _collect: (m.get("purpose") or "").strip(), Python's strip)
        purpose: classStrip(m.purpose),
        // stripped, as the desktop's _collect strips them (Python's strip:
        // classStrip): a floor of spaces is no floor ("(No Floor Level)"),
        // and 'Level 1 ' is Level 1
        floor: classStrip(m.floor_level),
        category: classStrip(m.category),
        sub: classStrip(m.sub_category),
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
        // A crossed outline is flagged in the report rather than silently
        // totalled — the shoelace formula reads a bow-tie as near zero.
        selfIntersects: !!m.self_intersects,
        src: m0,
        materials: [],
      };

      entry.materials = lineEntries(m, entry, sheet);
      // the work area it is filed in, by name ('' none) -- asked only by a
      // report grouped by area: its rows and its lines go under it
      // (desktop _collect's "wa")
      if (filters.areaNames) {
        const wa = filters.areaNames[workAreaOf(m0)];
        entry.wa = typeof wa === 'string' ? wa : '';
        for (const mat of entry.materials) mat.wa = entry.wa;
      }
      if (linesOnly) {
        out.push(...linesFiledHere(entry, filters));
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
    // (desktop _collect: (ai.get("purpose") or "").strip(), Python's strip)
    purpose: classStrip(line.purpose),
    // (desktop _collect: (ai.get("floor_level") or fl or "").strip())
    floor: classStrip(line.floor_level || entry.floor),
    category: classStrip(line.category || entry.category),
    sub: classStrip(line.sub_category || entry.sub),
    costType: costTypeOf(line.cost_type),
    qty: line.total,
    // as stored (desktop _collect: ai.get("unit", "each")): 'each' only when
    // the line has no unit at all; a blank unit prints blank, and a null one
    // prints as Python prints it, None (H.pyStrOf) -- the Material List
    // prints both blank (r.get("unit") or "")
    unit: 'unit' in line ? line.unit : 'each',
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
 * the measurements the list totals, as the totals see them (counted) --
 * the ones filterPasses lets through the list's filters.
 * With a floor or group filter on (and the cost filter on All), the money
 * is the Estimate filtered to that floor and trade: it also counts the
 * lines filed on that floor or under that trade whose items are not
 * listed (collectItems' rows of their own, desktop _collect's
 * standalone_mat), so the footer and that Estimate agree to the cent --
 * the estimator's decision of 2026-12-07 ($187.00 on both, where the
 * listed items alone made $135.00). With the Labor or Material filter on
 * no report is filtered that way: the money is the listed items' and
 * everything they carry (the list says so when hovered).
 * `opts` (one object, every key optional):
 *   model    the counting model the list was built with, when it has one
 *            (the Items panel's own, made in the same rebuild from this
 *            project), so the footer does not make a second; without one,
 *            countingOf(project).
 *   plan     the job's nail plan (poolPlanOf of this project as it stands)
 *            when the caller already holds it -- the Items panel keeps the
 *            one it asked until the job changes. Left out (undefined), it
 *            is asked here; null is a plan too (boxes decided over `items`
 *            alone) and is used as given.
 *   filters  what the list is filtered to, in the Items panel's words
 *            ({costFilter: 'all' | 'labor' | 'material', floorFilter,
 *            groupFilter: null for none, '' for the blank one}); left out,
 *            nothing is filtered. Never part of the plan: the plan is the
 *            job's, whatever the list shows.
 */
export function footMoney(project, items, { model = null, plan, filters = null } = {}) {
  const entries = [];
  for (const m of items) {
    if (!reportQty(m)) continue;
    const entry = footEntry(m);
    entry.cost = itemCost(m);
    entry.materials = lineEntries(m, entry, '');
    entries.push(entry);
  }
  const f = reportFiltersOf(filters);
  if (f) {
    model = model || countingOf(project);
    entries.push(...filedHereRows(project, model, f));
  }
  return H.grandMoney(entries, plan !== undefined ? plan : poolPlanOf(project, model));
}

/** An item's entry as the footer's money needs it (collectItems' fields
 *  that lineEntries and the totals read). */
function footEntry(m) {
  return {
    kind: 'item', name: m.name || m.label || '',
    floor: classStrip(m.floor_level), category: classStrip(m.category),
    sub: classStrip(m.sub_category), costType: costTypeOf(m.cost_type), materials: [],
  };
}

/**
 * The Items panel's filters as the reports' ({floor, category, costType}),
 * when the footer must add what the Estimate filtered the same way adds:
 * a floor or group filter with the cost filter on All. null otherwise
 * (nothing filtered: the listed items are the whole Estimate; Labor or
 * Material: no report is filtered that way). The list never shows a
 * Measure ruler, so neither do these filters (the Report Center's default).
 */
function reportFiltersOf(filters) {
  if (!filters) return null;
  const { costFilter = 'all', floorFilter = null, groupFilter = null } = filters;
  if (costFilter && costFilter !== 'all') return null;
  if (floorFilter == null && groupFilter == null) return null;
  return { floor: floorFilter, category: groupFilter, costType: 'all', includeDims: false };
}

/**
 * The rows collectItems(project, _, filters) makes of the items the
 * filters do NOT let through: their lines filed on the filters' floor and
 * trade, each a row of its own (linesFiledHere) -- walked as collectItems
 * walks the store (what counts, what is a row, the counted quantity).
 */
function filedHereRows(project, model, filters) {
  const out = [];
  const keep = reportKeep(project, model.countedFilter());
  for (const key of Object.keys(project.measurements).sort(comparePageKeys)) {
    const pageIdx = Number(key);
    for (const m0 of project.measurements[key]) {
      if (!keep(pageIdx, m0)) continue;
      if (noReportRow(m0, filters)) continue;
      if (passes(m0, filters) || !passes(m0, { costType: filters.costType })) continue;
      const m = asCounted(model, pageIdx, m0);
      if (!reportQty(m)) continue;
      const entry = footEntry(m);
      entry.materials = lineEntries(m, entry, '');
      out.push(...linesFiledHere(entry, filters));
    }
  }
  return out;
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
  const keep = reportKeep(project, model.countedFilter());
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

/**
 * Reports > Export CSV… (and the Report Center's own Export CSV, which
 * hands its report's project and `{ area: null }`). In a work area the
 * menu's export is the area's, as the Report Center one line above it is
 * (desktop: every export goes through _open_report's dialog, and in an area
 * that is the area's) -- `opts.area` as openReportCenter takes it.
 */
export function exportCsv(project, pageLabel, filters = {}, opts = {}) {
  project = reportScoped(project, opts).project;
  filters = exportFilters(filters);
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
//
// THE DESKTOP'S WORKBOOK, MONEY KEPT (the estimator's decision of
// 2026-12-07): the desktop 3.11's own three sheets (TakeoffReportDialog.
// _export_excel), their heads, bands, rows and words cell for cell -- and,
// where the desktop's has no money, a Rate and a Total $ column at the right
// end of the Takeoff and Materials sheets, and under the Takeoff sheet the
// GRAND TOTAL, the Estimate Summary's own figure. Nothing of the desktop's
// moves: a workbook pointed at its cells reads the same cells.
//
//   Takeoff    Floor Level, Category, Sub-Category, Item / Material, Type,
//              Qty / Value, Unit, Page, Notes [, Rate, Total $]: banded
//              LABOR / MATERIAL > "  Floor Level: X" > "    Category: Y" >
//              "      sub", each item with its lines under it ("   ↳ name").
//   Materials  Floor Level, Category, Sub-Category, Parent Item, Parent Type,
//              Parent Qty, Material, Total Qty, Unit, Notes [, Rate,
//              Total $]: one row per line, banded by the line's own cost
//              type, floor, trade and Sub-group.
//   All Items  the 14 columns of the desktop's flat list (its CSV's rows,
//              ParentItemName second), its own money columns.
//
// The desktop's Takeoff and Materials sheets hold their quantities as TEXT
// (f"{v:.2f}", f"{v:g}"); this one writes the same digits as a NUMBER under
// a format that shows them (0.00, or General), so Excel can add them up --
// and as text only where the desktop's is no number ("12.5  (0.5 per sq
// ft)", a line priced per its item's quantity).

/** The Takeoff sheet's Type words (desktop _export_excel type_label). */
const WB_TYPE_LABEL = {
  area: 'Area', slope_area: 'Slope Area', distance: 'Distance', polyline: 'Polyline',
  linear_count: 'Array', count: 'Count', window: 'Window', door: 'Door',
  partition: 'Partition', header: 'Header',
};

/** Python's str.title(): a letter after a letter lower case, else upper. */
function pyTitle(s) {
  let out = '';
  let prev = false;
  for (const ch of String(s)) {
    const cased = ch.toLowerCase() !== ch.toUpperCase();
    out += cased ? (prev ? ch.toLowerCase() : ch.toUpperCase()) : ch;
    prev = cased;
  }
  return out;
}

/** Python's truth of a stored value: '', None, 0 and False are false. */
const pyTruthy = v => !(v === undefined || v === null || v === '' || v === 0 || v === false
  || Number.isNaN(v));

/** str(v) of a stored value as Python's f-string writes it (None, not ''). */
function pyText(v) {
  if (v === null) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  return v === undefined ? '' : String(v);
}

/** d.get(k, dflt): the stored value when the key is there, even a null. */
const getOr = (d, k, dflt) => (k in d ? d[k] : dflt);

/**
 * An item's Qty / Value and Unit cells (desktop _export_excel
 * value_and_unit): an area f"{v:.2f}" sq ft, a length f"{v:.2f}" ft, an
 * array its whole items 'items @ 16"', a count its points, an item on no
 * sheet its typed quantity f"{qty:g}" and its own unit, a pin one and its
 * size -- each a number holding the desktop's digits; anything else its
 * value as it is, no unit. `st`: the row's style.
 */
function wbValueAndUnit(m, st) {
  const t = m.type || '';
  const val = m.value || 0;
  switch (t) {
    case 'area': case 'slope_area': case 'grid': case 'tile':
      return [cell(Number(pyFixed(val, 2)), `${st}+fixed2`), 'sq ft'];
    case 'distance': case 'polyline':
      return [cell(Number(pyFixed(val, 2)), `${st}+fixed2`), 'ft'];
    case 'linear_count':
      return [cell(Math.trunc(Number(val)), st), `items @ ${pyG(getOr(m, 'spacing_in', 12))}"`];
    case 'count':
      return [cell((m.points || []).length, st), 'each'];
    case 'standalone':
      return [cell(gNumber(m.qty || 0), st), m.unit || 'each'];
    default: break;
  }
  if (PIN_PREFIX[t]) {
    const p = PIN_PREFIX[t];
    const w = getOr(m, `${p}width`, '');
    const h = getOr(m, `${p}height`, '');
    return [cell(1, st), pyTruthy(w) || pyTruthy(h) ? stripSpaceTimes(`${pyText(w)} × ${pyText(h)}`) : 'each'];
  }
  return [typeof val === 'number' ? cell(val, st) : cell(pyText(val), st), ''];
}

/**
 * A line's quantity on the Takeoff sheet (desktop qty_disp): its total
 * f"{total:g}" -- and, priced per its item's quantity, said so as the
 * desktop says it, "12.5  (0.5 per sq ft)" (text: it is no number).
 */
function wbLineQty(ai, total, st) {
  const mode = getOr(ai, 'qty_mode', ('qty_per' in ai && !('qty_mode' in ai)) ? 'per_unit' : 'total');
  if (mode === 'total') return cell(gNumber(total), st);
  const qty = getOr(ai, 'qty', getOr(ai, 'qty_per', 0));
  return cell(`${pyG(total)}  (${pyG(qty)} per ${pyText(getOr(ai, 'unit', 'each'))})`, st);
}

/** Python's sorted() of strings: by code point. */
const pySorted = keys => [...keys].sort(cmpCodePoints);

/**
 * What the desktop's workbook walks (TakeoffReportDialog._iter_measurements):
 * every sheet in page order, what counts, no child shape, Group or reference
 * distance, a Measure ruler only when the filters list them, and the floor,
 * trade and cost type filters -- a note, a callout and a pitch marker are
 * among them (the desktop lists them on its Takeoff sheet). [page, item as
 * stored, item as counted] each.
 */
function workbookWalk(project, filters) {
  const model = countingOf(project);
  const keep = reportKeep(project, model.countedFilter());
  const out = [];
  for (const key of Object.keys(project.measurements).sort(comparePageKeys)) {
    const pageIdx = Number(key);
    for (const m0 of project.measurements[key]) {
      if (!keep(pageIdx, m0)) continue;
      if (m0.group_child || NEVER_YIELDED.has(m0.type)) continue;
      if (m0.type === DIMENSION_TYPE && !listsDims(filters)) continue;
      if (!passes(m0, filters)) continue;
      out.push([pageIdx, m0, asCounted(model, pageIdx, m0)]);
    }
  }
  return out;
}

/** A desktop band row: its words in the first cell, across `n` columns. */
const bandRow = (text, st, n) => [cell(text, st, n)];

/** The money cells at the right end: a rate (a counted nail line's to its
 *  places) and a total, blank where there is no money. */
function moneyCells(rate, cost, st, perNail = false) {
  return [cell(rate || null, `${st}+${perNail ? 'money6' : 'money'}`), cell(cost || null, `${st}+money`)];
}

/**
 * The workbook's three sheets, as writeWorkbook takes them, or null when the
 * report has nothing in it. `filters` as collectRows'. Exported for the
 * tests: what exportWorkbook writes, cell for cell.
 */
export function workbookSheets(project, pageLabel, filters = {}) {
  const items = collectItems(project, pageLabel, filters);
  const rows = collectRows(project, pageLabel, filters);
  if (!items.length && !rows.length) return null;
  const walk = workbookWalk(project, filters);
  const pageOf = pg => (pg < 0 ? '—' : pageLabel(pg));
  // each yielded item's report entry (its rate, money and lines' money):
  // an item the reports price; a note, a callout or an item of no quantity
  // has none and its cells are blank
  const entryOf = new Map(items.filter(e => e.kind === 'item' && !e.standaloneMat).map(e => [e.src, e]));
  const plan = poolPlanOf(project);
  const BOX_REST_NAME = 'Counted nails and screws: the rest of the whole boxes';
  const rest = H.wholeBoxRest(items, plan);
  const restRow = rest && Math.abs(rest.money) > 0.004 ? rest : null;

  // ── Takeoff ──
  const T_COLS = ['Floor Level', 'Category', 'Sub-Category', 'Item / Material', 'Type',
    'Qty / Value', 'Unit', 'Page', 'Notes', 'Rate', 'Total $'];
  const NT = T_COLS.length;
  const s1 = [T_COLS.map(h => cell(h, 'dHead'))];
  // LABOR | MATERIAL > floor > trade > Sub-group, each stripped as Python
  // strips it; in each, the items in page order
  const tree = new Map();
  const at = (map, k) => { if (!map.has(k)) map.set(k, new Map()); return map.get(k); };
  for (const [pg, m0, m] of walk) {
    const leaf = at(at(at(tree, costTypeOf(m.cost_type)), classStrip(m.floor_level)), classStrip(m.category));
    const sub = classStrip(m.sub_category);
    if (!leaf.has(sub)) leaf.set(sub, []);
    leaf.get(sub).push([pg, m0, m]);
  }
  for (const ct of ['labor', 'material']) {
    if (!tree.has(ct)) continue;
    s1.push(bandRow(ct === 'labor' ? 'LABOR' : 'MATERIAL', ct === 'labor' ? 'dLabor' : 'dMatl', NT));
    const byFloor = tree.get(ct);
    let prev = [null, null, null];
    for (const fl of pySorted(byFloor.keys())) {
      const byCat = byFloor.get(fl);
      for (const cat of pySorted(byCat.keys())) {
        const bySub = byCat.get(cat);
        for (const sub of pySorted(bySub.keys())) {
          if (fl !== prev[0]) {
            s1.push(bandRow(`  Floor Level: ${fl || '(No Floor Level)'}`, 'dFloor', NT));
            prev = [fl, null, null];
          }
          if (cat !== prev[1]) {
            s1.push(bandRow(`    Category: ${cat || '(Uncategorized)'}`, 'dCat', NT));
            prev = [fl, cat, null];
          }
          if (sub && sub !== prev[2]) {
            s1.push(bandRow(`      ${sub}`, 'dSub', NT));
            prev[2] = sub;
          }
          for (const [pg, m0, m] of bySub.get(sub)) {
            const e = entryOf.get(m0);
            const [qty, unit] = wbValueAndUnit(m, 'dItem');
            s1.push([
              cell(fl, 'dItem'), cell(cat, 'dItem'), cell(sub, 'dItem'),
              cell(classStrip(m.name || m.label || ''), 'dItem'),
              cell(WB_TYPE_LABEL[m.type || ''] ?? pyTitle(m.type || ''), 'dItem'),
              qty, cell(unit, 'dItem'), cell(pageOf(pg), 'dItem'), cell(notesWithPurpose(m), 'dItem'),
              ...moneyCells(e && e.rate, e && e.cost, 'dItem'),
            ]);
            const pv = m.value || 0;
            (Array.isArray(m.associated_items) ? m.associated_items : []).forEach((ai, i) => {
              const mat = e && e.materials[i];
              s1.push([
                cell('', 'dLine'), cell('', 'dLine'), cell('', 'dLine'),
                cell(`   ↳ ${pyText(getOr(ai, 'name', ''))}`, 'dLine'), cell('Material', 'dLine'),
                wbLineQty(ai, assemblyTotal(ai, pv), 'dLine'), cell(getOr(ai, 'unit', 'each'), 'dLine'),
                cell('', 'dLine'), cell(notesWithPurpose(ai), 'dLine'),
                ...moneyCells(mat && mat.rate, mat && mat.cost, 'dLine', !!(mat && mat.boxOf && mat.boxPrice)),
              ]);
            });
          }
        }
      }
    }
  }
  // ...and under the desktop's rows, what the Estimate adds that they do
  // not hold, then its GRAND TOTAL. A line filed on the report's floor or
  // trade under an item that is not (only with a floor or trade filter):
  // a row of its own, "(material of X)", as on the printed reports. The
  // job buys counted nails and screws by the WHOLE box (desktop 3.09): the
  // lines above carry each its count's share of a box, and one row the rest
  // of the boxes, so the Total $ cells add up to the GRAND TOTAL (to within
  // a cent on a job of parts of a cent).
  s1.push([]);
  for (const e of items.filter(x => x.standaloneMat)) {
    s1.push([
      cell(e.floor, 'dLine'), cell(e.category, 'dLine'), cell(e.sub, 'dLine'),
      cell(`   ↳ ${e.name}`, 'dLine'), cell('Material', 'dLine'), cell(gNumber(e.qty), 'dLine'),
      cell(e.unit, 'dLine'), cell(e.sheet, 'dLine'),
      cell(`(material of ${e.ofName})${e.notes ? ` ${e.notes}` : ''}`, 'dLine'),
      ...moneyCells(e.rate, e.cost, 'dLine', !!(e.boxOf && e.boxPrice)),
    ]);
  }
  if (restRow) {
    s1.push(['', '', '', BOX_REST_NAME, '', '', '', '', restRow.said, '', cell(restRow.money, 'money')]);
  }
  // A total prints its money whenever it is not zero to the cent, a credit
  // too (the estimator's decision 2026-12-05), as on the Estimate Summary,
  // whose GRAND TOTAL this is, to the cent (H.grandMoney: the LABOR and
  // MATERIAL TOTALs as they print, added up -- the Items footer's; his
  // decision 2026-12-06); a total of exactly zero prints none.
  const grand = H.grandMoney(items, plan);
  s1.push([
    ...Array.from({ length: NT - 1 }, (_, k) => cell(k ? '' : 'GRAND TOTAL', 'grand')),
    cell(H.moneyShows(grand) ? grand : null, 'moneyGrand'),
  ]);

  // ── Materials ──
  const M_COLS = ['Floor Level', 'Category', 'Sub-Category', 'Parent Item', 'Parent Type',
    'Parent Qty', 'Material', 'Total Qty', 'Unit', 'Notes', 'Rate', 'Total $'];
  const NM = M_COLS.length;
  const s2 = [M_COLS.map(h => cell(h, 'dHead'))];
  const costFilter = filters.costType && filters.costType !== 'all' ? filters.costType : null;
  const groups = new Map();
  for (const [, m0, m] of walk) {
    const pfl = classStrip(m.floor_level);
    const pcat = classStrip(m.category);
    const psub = classStrip(m.sub_category);
    const pv = m.value || 0;
    const e = entryOf.get(m0);
    (Array.isArray(m.associated_items) ? m.associated_items : []).forEach((ai, i) => {
      const k = [costTypeOf(ai.cost_type), classStrip(ai.floor_level || pfl),
        classStrip(ai.category || pcat), classStrip(ai.sub_category || psub)];
      if (costFilter && k[0] !== costFilter) return;
      const id = JSON.stringify(k);
      if (!groups.has(id)) groups.set(id, { k, recs: [] });
      groups.get(id).recs.push({ m, ai, total: assemblyTotal(ai, pv), mat: e && e.materials[i] });
    });
  }
  const order = { labor: 0, material: 1 };
  const byKey = [...groups.values()].sort((a, b) => (order[a.k[0]] ?? 1) - (order[b.k[0]] ?? 1)
    || cmpCodePoints(a.k[1], b.k[1]) || cmpCodePoints(a.k[2], b.k[2]) || cmpCodePoints(a.k[3], b.k[3]));
  let mprev = [null, null, null, null];
  let parity = 0;
  let matTotal = 0;
  for (const { k: [ct, fl, cat, sub], recs } of byKey) {
    if (ct !== mprev[0]) {
      s2.push(bandRow(ct === 'labor' ? 'LABOR' : 'MATERIAL', ct === 'labor' ? 'dLabor' : 'dMatl', NM));
      mprev = [ct, null, null, null]; parity = 0;
    }
    if (fl !== mprev[1]) {
      s2.push(bandRow(`  Floor Level: ${fl || '(No Floor Level)'}`, 'dFloor', NM));
      mprev = [ct, fl, null, null]; parity = 0;
    }
    if (cat !== mprev[2]) {
      s2.push(bandRow(`    Category: ${cat || '(Uncategorized)'}`, 'dCat', NM));
      mprev = [ct, fl, cat, null]; parity = 0;
    }
    if (sub && sub !== mprev[3]) {
      s2.push(bandRow(`      ${sub}`, 'dSub', NM));
      mprev[3] = sub; parity = 0;
    }
    for (const { m, ai, total, mat } of recs) {
      const st = parity ? 'dAlt1' : 'dAlt0';
      s2.push([
        cell(fl, st), cell(cat, st), cell(sub, st),
        cell(classStrip(m.name || m.label || ''), st),
        cell(WB_TYPE_LABEL[m.type || ''] ?? pyTitle(m.type || ''), st),
        wbValueAndUnit(m, st)[0],
        // the line's name as it is stored (desktop ai.get("name", "") as a
        // cell's value): a null is a blank cell, not the f-string's "None"
        cell(getOr(ai, 'name', ''), st), cell(gNumber(total), st),
        cell(getOr(ai, 'unit', 'each'), st), cell(notesWithPurpose(ai), st),
        ...moneyCells(mat && mat.rate, mat && mat.cost, st, !!(mat && mat.boxOf && mat.boxPrice)),
      ]);
      if (mat) matTotal += mat.cost;
      parity ^= 1;
    }
  }
  // ...the rest of the whole boxes here too (every counted line is a line),
  // and the TOTAL of the Total $ cells above it
  if (s2.length > 1 || restRow) {
    s2.push([]);
    if (restRow) {
      s2.push(['', '', '', '', '', '', BOX_REST_NAME, '', '', restRow.said, '', cell(restRow.money, 'money')]);
      matTotal += restRow.money;
    }
    s2.push([
      ...Array.from({ length: NM - 1 }, (_, k) => cell(k ? '' : 'TOTAL', 'grand')),
      cell(H.moneyShows(matTotal) ? matTotal : null, 'moneyGrand'),
    ]);
  }

  // ── All Items ── the desktop's flat list (the CSV's rows), its 14
  // columns; its numbers already the export's (round(v, 4), round(rate, 4),
  // round(qty * rate, 2)), a quantity under General as the desktop's is, the
  // money shown to its own places ($0.125, a nail's $0.018333)
  const s3 = [WB_FLAT_COLUMNS.map(h => cell(h, 'dHead'))];
  rows.forEach((r, i) => {
    const st = `${i % 2 ? 'dAlt1' : 'dAlt0'}${r.ItemType === 'Material' ? 'Line' : ''}`;
    s3.push(WB_FLAT_COLUMNS.map(k => {
      const v = r[k];
      if (v === null || v === undefined) return cell('', st);
      if (k === 'ItemTotalCost') return cell(v, `${st}+money`);
      if (k === 'ItemUnitCost') return cell(v, `${st}+${pyRound(v, 4) === v ? 'money4' : 'money6'}`);
      return cell(v, st);
    }));
  });

  return [
    { name: 'Takeoff', rows: s1, cols: [14, 16, 16, 36, 14, 14, 14, 8, 30, 11, 12], freeze: 1 },
    { name: 'Materials', rows: s2, cols: [14, 16, 16, 28, 14, 10, 28, 10, 8, 24, 11, 12], freeze: 1 },
    { name: 'All Items', rows: s3, cols: [28, 24, 11, 12, 14, 20, 20, 10, 10, 10, 10, 11, 12, 32], freeze: 1 },
  ];
}

/** The All Items sheet's columns, the desktop's order (FLAT_COLS). */
const WB_FLAT_COLUMNS = [
  'ItemName', 'ParentItemName', 'ItemCostType', 'ItemType', 'ItemFloorLevel', 'ItemCategory',
  'ItemSubCategory', 'ItemLocation', 'ItemArea', 'ItemDistance', 'ItemCount', 'ItemUnitCost',
  'ItemTotalCost', 'ItemDescription',
];

/** Reports > Export Excel… -- in a work area, the area's (as exportCsv). */
export async function exportWorkbook(project, pageLabel, filters = {}, opts = {}) {
  project = reportScoped(project, opts).project;
  filters = exportFilters(filters);
  const sheets = workbookSheets(project, pageLabel, filters);
  const tl = reportTakeoff(project);
  if (!sheets) {
    await D.alertDialog('Nothing to export', nothingWords(tl));
    return;
  }
  // The takeoff it is of, in the workbook's own title and every sheet's
  // printed header (the desktop's wb.properties.title and oddHeader): no
  // cell, row or column is added, so nothing pointed at the cells shifts.
  const blob = writeWorkbook(sheets, tl ? { title: `Takeoff: ${tl.label}`, header: `Takeoff: ${tl.label}` } : null);
  download(blob, fileName(project, tl, 'xlsx'));
}

// ── the Report Center ─────────────────────────────────────────────────────

/**
 * The Report Center's ticks, in the desktop's order, with its words and
 * its defaults (ReportCenterDialog: notes, sheet references, associated
 * materials, dimensions -- off: a Measure reading is a ruler, not takeoff
 * -- group subtotals, unit costs, totals only). [key, label, ticked].
 */
export const REPORT_OPTIONS = [
  ['notes', 'Include notes', true],
  ['sheets', 'Include sheet references', true],
  ['mats', 'Include associated materials', true],
  ['dims', 'Include dimensions', false],
  ['subs', 'Show group subtotals', true],
  ['costs', 'Include unit costs ($)', true],
  ['totalsOnly', 'Totals only (no item rows)', false],
];

/** A tick's label as the dialog shows it: the dimensions one with how many
 *  rulers the job has, "Include dimensions  (3)" (desktop, two spaces). */
export function optionLabel(key, label, nDims = 0) {
  return key === 'dims' && nDims ? `${label}  (${nDims})` : label;
}

/** The Include dimensions box's hover words (desktop ReportCenterDialog's
 *  _tip), and what it says when a ruler carries a rate. */
export function dimsTip(nPriced) {
  let tip = 'Readings from the Measure tool — 1\'-6", 12\'-10" and the like.\n'
    + 'They are rulers, not takeoff items: no name, no trade, no price,\n'
    + 'and the Items panel has never listed one. Reports and exports\n'
    + 'leave them out. Tick this to list them anyway.';
  if (nPriced) {
    tip += `\n\n${nPriced === 1 ? 'One of them carries' : `${nPriced} of them carry`}`
      + ' a rate per foot, so that cost is left out too.';
  }
  return tip;
}

/** Where the Report Center asks which work area it is of and what the job's
 *  areas are called, when its caller does not say (the toolbar's Report):
 *  fn() -> {active: the record of the area he is in or null, names: {area
 *  id: name} of the job's areas, null with none}. Set once by the app. */
let reportScopeHook = null;
export function setReportScope(fn) { reportScopeHook = typeof fn === 'function' ? fn : null; }

/**
 * What a report or an export asked for without naming its scope is of:
 * {project (the area's report view when in an area), areaNames}. `opts.area`
 * the record of the area (null: the whole takeoff); left out, the area he
 * is in (the hook's `active`). A project that is already a report view (an
 * area's) is that report's, whatever the hook says.
 */
function reportScoped(project, opts = {}) {
  let scope = { active: null, names: null };
  try { if (reportScopeHook) scope = { ...scope, ...(reportScopeHook() || {}) }; } catch { /* the whole takeoff */ }
  const area = opts.area !== undefined ? opts.area : scope.active;
  const areaNames = opts.areaNames !== undefined ? opts.areaNames : scope.names;
  if (!project.reportArea && area && area.area_id) project = workAreaReport(project, area.area_id, area.label);
  return { project, areaNames };
}

/**
 * The Report Center. `area`: the record of the work area it reports (its
 * Report button, its menu's This Area's Report…), null for the whole
 * takeoff; left out, the area he is in (desktop _open_report: the toolbar's
 * Report reports what the Items list shows). `areaNames`: {area id: name}
 * of the job's areas, for "Group: Work Area → Trade"; left out, the app's.
 */
export async function openReportCenter(project, pageLabel, opts = {}) {
  const scoped = reportScoped(project, opts);
  project = scoped.project;
  const areaNames = scoped.areaNames;
  // "Group: Work Area → Trade": a job with areas whose takeoff has work in
  // one (desktop ReportCenterDialog); an area's own report has none
  const byArea = offersAreaGroupBy(project, areaNames);
  const floors = distinct(project, 'floor_level');
  const cats = distinct(project, 'category');
  const tl = reportTakeoff(project);
  // (its own Export buttons export exactly this report: `{ area: null }`,
  // the project as handed -- an area's view stays the area's)
  // the letterhead's company, from this device's Settings (the desktop's
  // Material List reads its own)
  const company = savedCompany();

  await D.showDialog(close => {
    const body = D.el('div');
    // (its look is css/app.css's rc-* rules: a side list, and on a phone
    // held upright the list above the preview as a wrapping row of buttons)
    const layout = D.el('div', 'rc-layout');

    // Left: the report list.
    const list = D.el('div', 'rc-list');
    let selected = 'estimate';
    const rebuildList = () => {
      list.textContent = '';
      for (const [key, label, tip] of REPORTS) {
        const b = document.createElement('button');
        b.className = `rc-rep${key === selected ? ' on' : ''}`;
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
    const groupSel = D.select([['ft', 'Group: Floor → Trade'], ['tf', 'Group: Trade → Floor'],
      ...(byArea ? [['wa', 'Group: Work Area → Trade']] : [])], 'ft');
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
    // The Measure rulers: the count is on the label — the one place that
    // says how much is left out — and the hover says what a priced one
    // leaves out
    let nDims = 0;
    let nPriced = 0;
    for (const [, m] of project.allItems()) {
      if (m.type !== DIMENSION_TYPE) continue;
      nDims += 1;
      if ((Number(m.unit_cost) || 0) > 0) nPriced += 1;
    }
    // The desktop's words, in its order and ticked as it ticks them
    // (REPORT_OPTIONS: the estimator's decision of 2026-12-05 that the
    // words match)
    for (const [key, label, on] of REPORT_OPTIONS) addCheck(key, optionLabel(key, label, nDims), on);
    checks.dims.parentElement.title = dimsTip(nPriced);
    for (const s of [floorSel, tradeSel, groupSel]) s.addEventListener('change', preview);
    right.appendChild(opts);

    if (tl && !tl.area) {
      // Which takeoff these reports are of, above the preview: the others
      // are in none of them.
      const note = D.el('div', 'takeoff-note', `This is the takeoff ${tl.label}. This job also has `
        + `${tl.words}, worked on in the desktop app — ${tl.others.length === 1 ? 'it is' : 'they are'} `
        + 'in none of these reports.');
      note.style.cssText = 'font-size:11.5px;line-height:1.4;color:#bdbdbd;overflow-wrap:anywhere';
      right.appendChild(note);
    }

    const frame = D.el('div', 'rc-frame');
    // White under the report on its own as well: after an update sw.js may
    // serve this module beside the older css/app.css, which has no rc-*
    // rules, and the report's dark text would sit on the dialog's dark ground
    frame.style.cssText = 'background:#fff;color:#111';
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
        areaNames: byArea ? areaNames : null,
        notes: checks.notes.checked,
        sheets: checks.sheets.checked,
        materials: checks.mats.checked,
        subtotals: checks.subs.checked,
        costs: checks.costs.checked,
        totalsOnly: checks.totalsOnly.checked,
      };
      lastHtml = buildReportHtml(project, pageLabel, selected, filters, options, company);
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
      cls: 'rc-dlg',
      body,
      buttons: [
        D.button('Print / PDF', '', () => printHtml(lastHtml, printTitle())),
        D.button('Export CSV', '', () => exportCsv(project, pageLabel,
          { includeDims: checks.dims.checked }, { area: null })),
        D.button('Export Excel', '', () => exportWorkbook(project, pageLabel,
          { includeDims: checks.dims.checked }, { area: null })),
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
    // A ruler, a note, a callout, a pitch marker or a Group is a drafting
    // aid, born with a blank floor and trade: its blank offered "(No Floor
    // Level)" and "(Uncategorized)" when nothing reportable was unfiled --
    // choices that then selected nothing. A floor or trade one of them
    // really carries still counts (desktop: "if fl or not aid").
    const aid = NO_ROW_TYPES.has(m.type) || NEVER_YIELDED.has(m.type) || m.type === DIMENSION_TYPE;
    const v = classStrip(m[field]);
    if (v || !aid) seen.add(v);
    if (field !== 'category' || aid) continue;
    for (const ai of Array.isArray(m.associated_items) ? m.associated_items : []) {
      if (ai && typeof ai === 'object') seen.add(classStrip(ai.category || m.category));
    }
  }
  // in the desktop's order (sorted(key=lambda s: (s == "", s))): the blank
  // one last, the rest by code point as Python compares text -- the
  // browser's language order put '﻿L1' between 'L1' and 'L2'
  return [...seen].sort((a, b) => (a === '') - (b === '') || H.pyStrCmp(a, b));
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
        // its item, named on its row: "(material of Floor A)" (desktop
        // _grouped_html)
        ofName: H.rowName(it),
        standaloneMat: true,
        materials: [],
      });
    }
  }
  return out;
}

/**
 * A printed report, whole (desktop ReportCenterDialog._build_html).
 * `company`: the letterhead's company fields (this device's Settings:
 * company_name, company_address, company_phone, company_email,
 * company_license), for the Material List; none, no company lines.
 */
export function buildReportHtml(project, pageLabel, key, filters, options, company = null) {
  const model = countingOf(project);
  // The takeoff the reports are of, in the closing band and tables too:
  // another takeoff's work on another version is not this report's to list
  // -- nor, in a work area's report, the work of the rest of the takeoff.
  const area = project.reportArea ? project.reportArea.id : null;
  const listsRow = m => inTakeoffList(m, REPORT_TAKEOFF)
    && (area === null || workAreaOf(m) === area)
    && (m.type !== DIMENSION_TYPE || listsDims(filters || {}));
  // the versions line under the filter line, the work not counted after
  // the body (the desktop's places for them)
  const band = versionsLine(model, pageLabel, listsRow);
  const tail = notCountedHtml(model, pageLabel, listsRow);
  return buildReportBody(project, pageLabel, key, filters || {}, options || {},
    { band, tail, company });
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
  return '<p style="font-size:8pt; color:#8a5a12; background:#fdf3e0;'
    + ` padding:4px 6px; margin-top:2px;">${H.esc(txt)}</p>`;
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
  // the desktop's markup and words (_other_versions_html, _waiting_html),
  // but for the sentence that says where he changes it: the desktop's names
  // its own controls (the version bar at the top of its Pages panel; a
  // waiting row in its Pages list), which the iPad does not have. The iPad
  // says what is true here -- Count this version, on the version bar above
  // the drawing; pairing a waiting page is done in the desktop app, as the
  // iPad's Revisions panel says.
  const tableHead = cols => '<table width="100%" cellpadding="3" cellspacing="0" border="1" '
    + `style="border-collapse:collapse; font-size:8pt; border-color:${H.ML_RULE};">`
    + `<tr style="background:${H.C_ROW};">`
    + cols.map((c, i) => (i === cols.length - 1 ? `<th align="right">${c}</th>` : `<th align="left">${c}</th>`)).join('')
    + '</tr>';
  const body = r => `<tr>${r.map((c, i) => (i === r.length - 1
    ? `<td align="right">${H.esc(c)}</td>` : `<td>${H.esc(c)}</td>`)).join('')}</tr>`;
  const head = words => `<h3 style="color:${H.C_LABOR}; margin-top:16px;">${words}</h3>`
    + `<p style="font-size:8pt; color:${H.C_MUTED};">`;
  let out = '';
  if (rows.length) {
    out += head('Not counted — takeoff on other versions of these sheets')
      + 'Every sheet is priced from one of its drawings. This is the work on the others: '
      + 'kept, not deleted, and not in the totals above. Count this version, on the version bar, is '
      + 'where that changes.</p>'
      + tableHead(['Sheet', 'Version', 'Item', 'Quantity']) + rows.map(body).join('') + '</table>';
  }
  const wait = model.waitingBook(listsRow);
  if (wait.length) {
    out += head('Not counted — waiting: takeoff on pages that are no drawing of any sheet now')
      + 'Traced on revision pages that were un-paired from the sheet they were filed '
      + 'under, or whose revision was removed. Kept, not deleted, and counted nowhere: pair each page '
      + 'again in the desktop app — its takeoff goes with it.</p>'
      + tableHead(['Filed under', 'Where its page is', 'Item', 'Quantity'])
      + wait.map(([pg, m, why]) => body([pageLabel(pg), why, m.name || m.label || '(unnamed)', valueLine(m)])).join('')
      + '</table>';
  }
  return out;
}

function buildReportBody(project, pageLabel, key, filters, options, { band = '', tail = '', company = null } = {}) {
  const md = project.metadata;
  const title = (REPORTS.find(r => r[0] === key) || [])[1] || 'Report';
  const tl = reportTakeoff(project);
  const takeoffName = tl ? tl.label : null;

  // Always collect everything; the cost split happens after the materials have
  // been promoted, never before.
  // (grouped by work area: each entry carries its area's name)
  const byArea = options.groupBy === 'wa' && options.areaNames ? { areaNames: options.areaNames } : {};
  const all = collectItems(project, pageLabel, { ...filters, costType: 'all', ...byArea });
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
    // A self-contained sheet: its own letterhead and no "Generated by" --
    // it goes to the lumber yard; the versions line and the work not
    // counted after it (desktop _build_html)
    return H.reportPage('', H.matListHtml(md, rows, takeoffName, filtered, plan, company) + band, tail, false);
  }

  const head = H.docHeader(md, title, SUBTITLES[key],
    { takeoffName, floor: filters.floor, trade: filters.category, band });
  const items = key === 'mto' ? flattenFor(all, 'material')
    : key === 'labor' ? flattenFor(all, 'labor')
    : all;

  let body;
  if (key === 'windows' || key === 'doors') {
    const kind = key === 'windows' ? 'window' : 'door';
    body = H.scheduleHtml(scheduleRows(all, kind), kind, options);
  } else if (key === 'rollup') {
    body = H.rollupHtml(items, options, plan);
  } else {
    // The promoted lists already hold their materials as rows, so the
    // nesting pass must not run again over them. The GRAND TOTAL on the
    // Estimate Summary alone (the estimator's decision of 2026-12-07).
    const opts = (key === 'mto' || key === 'labor')
      ? { ...options, materials: false, plan } : { ...options, plan, grand: key === 'estimate' };
    body = H.groupedHtml(items, opts);
  }
  return H.reportPage(head, body, tail);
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
