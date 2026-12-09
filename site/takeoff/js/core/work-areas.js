// work-areas.js -- the desktop's WORK AREAS (3.11), kept safe on the iPad.
//
// A work area is a named, coloured part of one sheet that the desktop takes
// off on its own. It is two things in the file, both written by the desktop:
//
//   * a record in metadata.work_areas:
//       {area_id: "wa-...", label: "Stairs", color: [r, g, b], list_id: "",
//        page: 12, sheet_label: "A2.1", sheet_size: [w, h], points: [[x, y], ...]}
//   * a TAG on the work made in it: `work_area: "wa-..."` on its items and
//     marks (absent = in no area).
//
// The iPad does not draw, rename or delete areas (the desktop does); since
// v37 it shows them and works in them (the T1 half, at the end of this
// file). Before anything else it must KEEP them: a sheet deleted, added or renumbered
// here must leave every record on its own sheet, or the desktop's open-time
// proof (_work_area_sheet_proof) finds an area on the wrong sheet or none.
//
// The desktop's own functions this ports, by name:
//   WORK_AREA_KEY, workAreaMayCarry, workAreaOf,   WORK_AREA_KEY, work_area_may_carry,
//   setWorkArea                                    work_area_of, _set_work_area
//   areaRecords                                    PDFCacheViewer.work_areas
//   sheetLabelRaw                                  PDFCacheViewer._sheet_label_raw
//   workAreaPageWords                              PDFCacheViewer._work_area_page_words
// and the web's own (the iPad does not prove records on open, so it cannot
// trust a record's page index the way the desktop's funnel does):
//   sheetDeleteJudge / workAreaDeleteSizes / workAreaEvidence
//                                     -- the fit guard of a sheet delete:
//                                        the desktop proof's steps, run on
//                                        the record of the deleted sheet;
//   restampSheetLabels                -- a sheet-number change, said to the
//                                        records that were in step with it;
//   workAreasOpenWords                -- what opening the job says of them.
//
// Pure: no DOM, no Project. The metadata and the stores are handed in.

import { isTakeoffType, pyInt } from './revisions.js';
import { classStrip, pyCasefold } from './classify.js';
import { cleanTakeoffName, idStr, takeoffLists, takeoffListScoped } from './takeoff-lists.js';
import { pyRound, pyRoundInt } from './pyformat.js';
import { TAKEOFF_PALETTE } from '../render/theme.js';

/** The item's key that names its work area (desktop WORK_AREA_KEY). */
export const WORK_AREA_KEY = 'work_area';
/** How long a work area's name may be (desktop WORK_AREA_NAME_MAX). */
export const WORK_AREA_NAME_MAX = 60;
/** The colour a record that holds none is read as: the palette's first. */
const FIRST_COLOUR = TAKEOFF_PALETTE[0].slice(0, 3);

const isDict = v => !!v && typeof v === 'object' && !Array.isArray(v);

/** Can this piece of work belong to a work area? Every item and every mark
 *  can, but a callout pin and a picture kept for the sheet overlay.
 *  (desktop work_area_may_carry) */
export function workAreaMayCarry(x) {
  if (!isDict(x)) return false;
  if (x.type === 'page_ref') return false;
  if (x.subtype === 'cad' && x.as_overlay) return false;
  return true;
}

/** The work area a piece of work was made in; '' when none -- read as the
 *  desktop reads it, str(x or "").strip(). (desktop work_area_of) */
export function workAreaOf(x) {
  if (!workAreaMayCarry(x)) return '';
  return idStr(x[WORK_AREA_KEY]);
}

/** THE ONE WAY the tag is written: SET when `areaId` names one and `dst`
 *  may carry it, POPPED otherwise. (desktop _set_work_area) */
export function setWorkArea(dst, areaId) {
  if (!isDict(dst)) return;
  const aid = idStr(areaId);
  if (aid && workAreaMayCarry(dst)) dst[WORK_AREA_KEY] = aid;
  else delete dst[WORK_AREA_KEY];
}

// Python's float() of a JSON value, or null where float() raises.
function pyFloat(v) {
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    const t = classStrip(v).toLowerCase();
    if (/^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/.test(t)) return Number(t);
    if (/^[+-]?(inf|infinity)$/.test(t)) return t.startsWith('-') ? -Infinity : Infinity;
    if (/^[+-]?nan$/.test(t)) return NaN;
  }
  return null;
}

/** An area record's outline as [[x, y], ...] floats, or [] when it is not
 *  one (fewer than 3 finite numeric corners). (desktop work_area_points) */
export function workAreaPoints(rec) {
  const pts = isDict(rec) ? rec.points : null;
  if (!pts) return [];
  if (!Array.isArray(pts)) return [];
  const out = [];
  for (const p of pts) {
    if (!Array.isArray(p) || p.length < 2) return [];
    const x = pyFloat(p[0]), y = pyFloat(p[1]);
    if (x === null || y === null || !Number.isFinite(x) || !Number.isFinite(y)) return [];
    out.push([x, y]);
  }
  return out.length >= 3 ? out : [];
}

/** A stored colour read back as [r, g, b] 0..1, or the palette's first.
 *  (desktop work_area_colour) */
export function workAreaColour(c) {
  if (Array.isArray(c) && c.length >= 3) {
    const v = c.slice(0, 3).map(pyFloat);
    if (v.every(x => x !== null && x >= 0 && x <= 1)) return v;
  }
  return FIRST_COLOUR.slice();
}

/** A work area's name as a file may hold it; '' when nothing is left that
 *  could name one. (desktop clean_work_area_name: clean_takeoff_name's rules) */
export function cleanWorkAreaName(name) {
  return cleanTakeoffName(name);
}

/** `name`, or the first "name (2)", "name (3)" ... no other work area has in
 *  any capitals. (desktop free_work_area_name) */
export function freeWorkAreaName(name, taken = []) {
  const nm = cleanWorkAreaName(name) || 'Work Area';
  const low = new Set([...(taken || [])].map(t => pyCasefold(idStr(t))));
  if (!low.has(pyCasefold(nm))) return nm;
  const chars = Array.from(nm);
  for (let n = 2; ; n += 1) {
    const tail = ` (${n})`;
    const got = chars.slice(0, Math.max(0, WORK_AREA_NAME_MAX - tail.length)).join('')
      .replace(/ +$/, '') + tail;
    if (!low.has(pyCasefold(got))) return got;
  }
}

/**
 * The job's work areas, as copies, put right as the desktop reads them
 * (PDFCacheViewer.work_areas): a record with no id, a repeated id, fewer
 * than 3 numeric corners or no whole-number page is no area and is left
 * out; names are made unique in the job; a colour that is not one is the
 * palette's first. Any other field is kept. Never writes `md`.
 */
export function areaRecords(md) {
  const out = [];
  const recs = isDict(md) ? md.work_areas : null;
  if (!Array.isArray(recs)) return out;
  const seen = new Set(), taken = [];
  for (const r of recs) {
    if (!isDict(r)) continue;
    const aid = idStr(r.area_id);
    if (!aid || seen.has(aid)) continue;
    const pts = workAreaPoints(r);
    if (!pts.length) continue;
    const page = pyInt(r.page);
    if (!page.ok) continue;
    seen.add(aid);
    const rec = { ...r };
    rec.area_id = aid;
    rec.page = page.n;
    rec.points = pts.map(([x, y]) => [pyRound(x, 2), pyRound(y, 2)]);
    rec.color = workAreaColour(r.color).map(v => pyRound(v, 3));
    rec.list_id = idStr(r.list_id);
    rec.label = freeWorkAreaName(cleanWorkAreaName(r.label) || 'Work Area', taken);
    taken.push(rec.label);
    out.push(rec);
  }
  return out;
}

/** A main sheet's own number as typed or read -- '' when it has none. Not
 *  project.pageLabel, whose "Pag: 7" stand-in is no number.
 *  (desktop _sheet_label_raw) */
export function sheetLabelRaw(md, i) {
  const custom = isDict(md?.page_labels_custom) ? md.page_labels_custom : {};
  const labels = Array.isArray(md?.page_labels) ? md.page_labels : [];
  const lbl = custom[String(i)] || (i >= 0 && i < labels.length ? labels[i] : '');
  return classStrip(lbl || '');
}

/** {area id: Set of main page indices} -- where each area's tagged items and
 *  marks sit (the desktop proof's evidence: pages 0..pageCount-1 only). */
export function workAreaEvidence(measurements, annotations, pageCount) {
  const evid = new Map();
  for (const store of [measurements, annotations]) {
    for (const [k, lst] of Object.entries(store || {})) {
      const pg = Number(k);
      if (!Number.isInteger(pg) || pg < 0 || pg >= pageCount) continue;
      for (const x of lst || []) {
        const a = workAreaOf(x);
        if (!a) continue;
        if (!evid.has(a)) evid.set(a, new Set());
        evid.get(a).add(pg);
      }
    }
  }
  return evid;
}

/**
 * THE FIT GUARD of a sheet delete. The desktop's funnel drops the record
 * whose page is deleted -- safe there, because every record was proven on
 * open (_work_area_sheet_proof). The iPad proves nothing, and a job last
 * moved by 3.10 (or by the iPad before v37) can reach it with a record whose
 * page index names ANOTHER sheet: dropping by index could delete a live
 * area, and keep the one whose sheet really goes.
 *
 * So each record is put through the desktop proof's own steps, in its
 * order, on the job as it is BEFORE the delete (proofPlace), and a record
 * goes with the deleted sheet only when the proof would have placed it
 * there -- the desktop, which proved it on open, would then drop it:
 *
 *   * the record of the deleted sheet: all its tagged work on that sheet,
 *     it goes (the proof keeps it there or drops it -- gone either way); no
 *     proof fields (sheet_label / sheet_size), taken by its index as the
 *     desktop takes it, unless its work is elsewhere; else the proof: here,
 *     it goes; ANOTHER sheet, {page} -- it moves there, as the proof moves
 *     it; found nowhere (step 5: the proof keeps it on this sheet to be
 *     checked, or drops it), it goes, as it would on the desktop;
 *   * the record of another sheet: it goes only when the proof places it
 *     on the deleted sheet; when the deleted sheet has its number and the
 *     proof places it on a third sheet, {page} -- it moves there (with its
 *     twin gone, step 1 would take its own out-of-date page as proven);
 *     else 'keep' (the funnel moves it as ever).
 *
 * A size the proof needs and could not be read proves nothing: the record
 * is kept ('keep': the deleted sheet's with its page untouched, for the
 * desktop's proof to place on the next open). An area is never dropped on
 * a guess.
 *
 * `ctx` = {index, labels: [sheetLabelRaw of every sheet], sizes: {page:
 * [w, h] true pixels, or null when it could not be read}, evidence
 * (workAreaEvidence)} -- see sheetDeleteJudge. A size the steps need that
 * is not in `sizes` is NEEDED: the answer is then {need: [pages]}, which
 * workAreaDeleteSizes reads; the judge itself reads it as 'keep'. An
 * unknown size proves nothing.
 */
function deleteVerdict(rec, ctx) {
  if (!isDict(rec) || !ctx) return 'keep';
  const pg = pyInt(rec.page === undefined ? -1 : rec.page);
  if (!pg.ok) return 'keep';
  const page = pg.n;
  const d = ctx.index;
  const on = ctx.evidence?.get(idStr(rec.area_id)) || new Set();
  const size = rec.sheet_size;
  const hasProof = rec.sheet_label !== undefined && rec.sheet_label !== null
    && Array.isArray(size) && size.length >= 2;
  if (page === d) {
    if (on.size > 0 && [...on].every(p => p === d)) return 'goes';
    if (!hasProof) return on.size === 0 ? 'goes' : 'keep';
    const v = proofPlace(rec, ctx, page, on);
    if (v.need) return v;
    if (v === 'unknown') return 'keep';
    if (v === 'unproven') return 'goes';
    return v.page === d ? 'goes' : { page: v.page };
  }
  // Another sheet's record. The proof can place it on the deleted sheet
  // only by its work (all of it there) or by the deleted sheet's number.
  if (!hasProof) return 'keep';
  const lab = idStr(rec.sheet_label);
  const labels = ctx.labels || [];
  const maybe = (on.size === 1 && on.has(d))
    || (labels[d] === lab && (on.size === 0 || on.has(d)));
  // ...and when the deleted sheet has its number (not blank), the delete
  // changes what that number proves: with the other sheet of its number
  // and size gone, the proof's step 1 takes the record's OWN page as proven
  // -- an out-of-date page, when the proof run now places the area
  // elsewhere by its work (its sheet renumbered by 3.10 or v36), and the
  // heal then takes the tags off that work.
  const twin = !!lab && labels[d] === lab;
  if (!maybe && !twin) return 'keep';
  const v = proofPlace(rec, ctx, page, on);
  if (v.need) return v;
  if (typeof v !== 'object') return 'keep';
  if (v.page === d) return 'goes';
  // So it moves where the proof puts it now, as the desktop's open-time
  // proof would have moved it before the delete.
  return twin && v.page !== page ? { page: v.page } : 'keep';
}

/**
 * Where the desktop's _work_area_sheet_proof puts record `rec` (recorded
 * on `page`, its work on the sheets `on`), for a record with its proof
 * fields: {page} (steps 1-4), 'unproven' (step 5: kept where it is to be
 * checked, or dropped), {need: [pages]} when a size it must compare is not
 * read yet, 'unknown' when one could not be read.
 */
function proofPlace(rec, ctx, page, on) {
  const size = rec.sheet_size;
  const lab = idStr(rec.sheet_label);
  let want = null;
  const w = pyFloat(size[0]), h = pyFloat(size[1]);
  if (w !== null && h !== null && Number.isFinite(w) && Number.isFinite(h)) {
    want = [pyRoundInt(w), pyRoundInt(h)];
  }
  const labels = ctx.labels || [];
  const n = labels.length;
  const sizes = ctx.sizes || {};
  const sizeOf = ctx.sizeOf || (p => sizes[String(p)]);
  const need = new Set();
  // Is sheet p's true size the record's? true / false, or undefined when it
  // is not known (needed, or unreadable).
  const sizeIs = p => {
    if (!want || !(p >= 0 && p < n)) return false;
    const s = sizeOf(p);
    if (s === undefined) { need.add(p); return undefined; }
    if (!Array.isArray(s)) return undefined;
    return pyRoundInt(Number(s[0])) === want[0] && pyRoundInt(Number(s[1])) === want[1];
  };
  // the proof's _fits(p): its number and its size
  const fits = p => (labels[p] === lab ? sizeIs(p) : false);
  const stuck = () => (need.size ? { need: [...need] } : 'unknown');
  const sameLab = [];
  for (let p = 0; p < n; p++) if (labels[p] === lab) sameLab.push(p);
  // 1. its number (not blank) and size, and no other sheet has both
  if (lab) {
    const fp = fits(page);
    if (fp === undefined) return stuck();
    if (fp) {
      const others = sameLab.filter(p => p !== page).map(fits);
      if (others.some(x => x === undefined)) return stuck();
      if (!others.some(Boolean)) return { page };
    }
  }
  // 2. its tagged work all on ONE sheet of its size
  if (on.size === 1) {
    const ev = [...on][0];
    const s = sizeIs(ev);
    if (s === undefined) return stuck();
    if (s) return { page: ev, by: 'work' };
  }
  // 3. its number and size where it is, none of its work elsewhere
  if (page >= 0 && page < n) {
    const fp = fits(page);
    if (fp === undefined) return stuck();
    if (fp && (on.size === 0 || on.has(page))) return { page };
  }
  // 4. ONE sheet with its number and size (among those its work is on)
  const cand = on.size ? [...on].filter(p => labels[p] === lab) : sameLab;
  const f = cand.map(p => [p, fits(p)]);
  if (f.some(([, x]) => x === undefined)) return stuck();
  const hits = f.filter(([, x]) => x).map(([p]) => p);
  if (hits.length === 1) return { page: hits[0], by: 'number' };
  // 5. none or several
  return 'unproven';
}

function deleteContext(md, measurements, annotations, pageCount, index, sizes) {
  return {
    index,
    labels: Array.from({ length: Math.max(0, pageCount) }, (_, p) => sheetLabelRaw(md, p)),
    sizes,
    evidence: workAreaEvidence(measurements, annotations, pageCount),
  };
}

/**
 * The judge of a delete of sheet `index`, on the job as it is NOW (before
 * the delete): a function rec -> 'goes' | 'keep' | {page} (deleteVerdict;
 * {page} names the sheet, as numbered before the delete, the record moves
 * to; 'keep' = the funnel's move, never a drop). `sizes` = the true sizes
 * workAreaDeleteSizes read; a size it did not read keeps the record. The
 * numbers and the work are read when the judge is made: make it before a
 * funnel shifts them.
 */
export function sheetDeleteJudge(md, measurements, annotations, pageCount, index, sizes = {}) {
  const ctx = deleteContext(md, measurements, annotations, pageCount, index, sizes || {});
  return rec => {
    const v = deleteVerdict(rec, ctx);
    return v && v.need ? 'keep' : v;
  };
}

/**
 * Where desktop 3.11's open-time proof (_work_area_sheet_proof) puts each
 * record, on the job as it is NOW: Map(area id -> verdict). The desktop
 * proves every record when it opens a job, because 3.10 and the iPad before
 * v37 moved sheets without moving the record; the iPad cannot know a job
 * was proven since, so it asks the same question before it shows an
 * outline or files work in one -- or it draws an area on the wrong sheet,
 * and the desktop takes the work filed there out of it on its next open.
 * On a job in step every record is placed where it says. Asked once per
 * area per job, as the desktop asks it on open (Project._waSettle).
 *
 *   {page}   placed: on its own sheet, or on the sheet the proof finds it
 *            on (steps 1-4), or a record with no proof fields whose page is
 *            in the job (taken as it is, as the desktop takes it);
 *   'check'  step 5, kept where it is to be checked (the desktop shows it
 *            and says "could not be matched -- check it"), or a size the
 *            proof needs could not be read;
 *   'gone'   the desktop drops it (no such sheet in the job, or step 5 on a
 *            sheet of another size);
 *   {need: [pages]}  a sheet size it must compare is not read yet.
 *
 * `sizeOf(p)` = sheet p's TRUE pixel size [w, h] (sheetPxSize), null when it
 * could not be read, undefined when it has not been read yet. Records are
 * areaRecords' (the repaired list); a record twice is proven once.
 */
export function workAreaProof(md, measurements, annotations, pageCount, sizeOf) {
  const out = new Map();
  const recs = areaRecords(md);
  if (!recs.length) return out;
  const ctx = deleteContext(md, measurements, annotations, pageCount, -1, {});
  ctx.sizeOf = sizeOf || (() => undefined);
  for (const rec of recs) {
    const page = rec.page;
    const inJob = page >= 0 && page < pageCount;
    const size = rec.sheet_size;
    const hasProof = rec.sheet_label !== undefined && rec.sheet_label !== null
      && Array.isArray(size) && size.length >= 2;
    if (!hasProof) { out.set(rec.area_id, inJob ? { page } : 'gone'); continue; }
    const on = ctx.evidence.get(rec.area_id) || new Set();
    const v = proofPlace(rec, ctx, page, on);
    if (v && v.need) { out.set(rec.area_id, v); continue; }
    // (`by`: how a record was found on ANOTHER sheet -- its work, or its
    // number -- which the desktop's sentence about the move names)
    if (v && typeof v === 'object') { out.set(rec.area_id, v.by ? { page: v.page, by: v.by } : { page: v.page }); continue; }
    if (v === 'unknown') { out.set(rec.area_id, 'check'); continue; }
    // step 5: kept where it is when the sheet there is its size, else dropped
    if (!inJob) { out.set(rec.area_id, 'gone'); continue; }
    const w = pyFloat(size[0]), h = pyFloat(size[1]);
    const want = w !== null && h !== null && Number.isFinite(w) && Number.isFinite(h)
      ? [pyRoundInt(w), pyRoundInt(h)] : null;
    const here = ctx.sizeOf(page);
    if (here === undefined) { out.set(rec.area_id, { need: [page] }); continue; }
    if (!Array.isArray(here)) { out.set(rec.area_id, 'check'); continue; }
    const fits = !!want && pyRoundInt(Number(here[0])) === want[0] && pyRoundInt(Number(here[1])) === want[1];
    out.set(rec.area_id, fits ? 'check' : 'gone');
  }
  return out;
}

/**
 * Write where the proof placed each area into its record, as the desktop's
 * open-time proof does (dict(r, page=ev)): `moves` = [[area id, from, to]].
 * The record areaRecords reads for that id is rewritten, and only while its
 * page still says `from` -- so the same moves can be put into an older
 * picture of the job (an undo level) without touching one that differs.
 * Returns how many records changed.
 */
export function writeProvenPages(md, moves) {
  const recs = isDict(md) && Array.isArray(md.work_areas) ? md.work_areas : null;
  if (!recs || !moves || !moves.length) return 0;
  let n = 0;
  for (const [id, from, to] of moves) {
    for (const r of recs) {
      if (!isDict(r) || idStr(r.area_id) !== id || !workAreaPoints(r).length) continue;
      const p = pyInt(r.page);
      if (!p.ok) continue;
      // the first such record is the one areaRecords takes for this id
      if (p.n === from && from !== to) { r.page = to; n += 1; }
      break;
    }
  }
  return n;
}

/**
 * What the open-time proof found moved, as the desktop says it when it
 * opens the job (_work_area_sheet_proof): "Work area Kitchen: its sheet A2
 * had moved — found it." -- one sentence per area, in the job's order.
 * `moves` = Project.takeWorkAreaMoves(); `sheetWords(p)` = the desktop's
 * _sheet_words (the sheet's number as shown, or "this sheet"). An area
 * found by its work names the sheet its work is on; one found by its
 * number names that number.
 */
export function workAreaMovedWords(moves, sheetWords) {
  return (moves || []).map(m => `Work area ${m.name}: its sheet `
    + `${m.by === 'work' ? sheetWords(m.to) : (m.lab || sheetWords(m.to))} had moved — found it.`);
}

/** One area the proof moved, for workAreaMovedWords: the desktop's name
 *  for it in that sentence (its record's own label cleaned, or "Work
 *  Area" -- never the unique name a repeated one is shown by), its number,
 *  the sheet it was found on and how. `at` = its place in the job's list. */
export function workAreaMoveFact(md, id, to, by, at) {
  const recs = isDict(md) && Array.isArray(md.work_areas) ? md.work_areas : [];
  let name = 'Work Area';
  let lab = '';
  for (const r of recs) {
    if (!isDict(r) || idStr(r.area_id) !== id || !workAreaPoints(r).length) continue;
    name = cleanWorkAreaName(r.label) || 'Work Area';
    lab = idStr(r.sheet_label);
    break;
  }
  return { at, name, lab, to, by: by === 'work' ? 'work' : 'number' };
}

/** The records of `proof` (workAreaProof) the iPad cannot show, each with
 *  its verdict: [{rec, why: 'check' | 'gone' | 'need'}]. */
export function unprovenWorkAreas(md, proof) {
  const out = [];
  if (!proof) return out;
  for (const rec of areaRecords(md)) {
    const v = proof.get(rec.area_id);
    if (v && typeof v === 'object' && !v.need) continue;
    out.push({ rec, why: v && v.need ? 'need' : (v || 'gone') });
  }
  return out;
}

/** Does this record go with the deleted sheet? (`judge` = a
 *  sheetDeleteJudge) */
export function goesWithSheet(rec, judge) {
  return !!judge && judge(rec) === 'goes';
}

/** How many sheets' sizes one delete may read for its judge. A raster set
 *  where every sheet is unnumbered could ask for all of them (step 4 for an
 *  area with no number and no work); past this the record is kept. */
export const DELETE_SIZE_READS = 24;

/**
 * The true pixel sizes (sheetPxSize) the judge of a delete of sheet `index`
 * needs, read before the question is asked: {page: [w, h] or null}. Only
 * the sheets the proof's steps reach are read -- the deleted sheet, the
 * sheets sharing a record's number, the sheets its work is on -- and only
 * for the records the delete could take (the deleted sheet's, and those
 * its number or work could place there).
 */
export async function workAreaDeleteSizes(pages, md, measurements, annotations, pageCount, index) {
  const sizes = {};
  const recs = isDict(md) && Array.isArray(md.work_areas) ? md.work_areas.filter(isDict) : [];
  if (!recs.length) return sizes;
  const ctx = deleteContext(md, measurements, annotations, pageCount, index, sizes);
  let read = 0;
  for (;;) {
    const fresh = new Set();
    for (const r of recs) {
      const v = deleteVerdict(r, ctx);
      if (v && v.need) for (const p of v.need) if (!(String(p) in sizes)) fresh.add(p);
    }
    if (!fresh.size) break;
    for (const p of fresh) {
      read += 1;
      sizes[String(p)] = read <= DELETE_SIZE_READS ? await sheetPxSize(pages, p) : null;
    }
  }
  return sizes;
}

/** Take the tag of each area in `ids` off every item and mark of `stores`
 *  (an area that went with its sheet: its work left elsewhere -- an item on
 *  no sheet, say -- is ordinary work now, as the desktop's save-time heal
 *  makes it). Returns how many tags were taken off. */
export function dropWorkAreaTags(stores, ids) {
  const gone = new Set(ids || []);
  if (!gone.size) return 0;
  let n = 0;
  for (const store of stores) {
    for (const lst of Object.values(store || {})) {
      for (const x of lst || []) {
        if (isDict(x) && WORK_AREA_KEY in x && gone.has(workAreaOf(x))) {
          setWorkArea(x, '');
          n += 1;
        }
      }
    }
  }
  return n;
}

/**
 * A sheet-number change, said to the work-area records on those sheets: a
 * record whose sheet_label was the sheet's OLD number takes the new one.
 * `oldLabels` is {page index: sheetLabelRaw before the change}; read the new
 * numbers from `md` after it. Only records that were in step are touched --
 * one holding another number was not proven here, and the desktop's proof
 * decides it. sheet_size is never touched. Call it inside the transact that
 * changes the number, so one Undo takes both back.
 */
export function restampSheetLabels(md, oldLabels, placed = null) {
  if (!isDict(md) || !Array.isArray(md.work_areas) || !md.work_areas.length) return 0;
  let n = 0;
  const out = md.work_areas.map(r => {
    if (!isDict(r) || r.sheet_label === undefined || r.sheet_label === null) return r;
    const p = pyInt(r.page);
    if (!p.ok) return r;
    // `placed` (area id -> page, Project.workAreasPlaced): the sheet the
    // desktop's proof places a record on, before the renumber. A record a
    // job moved by 3.10 or the v36 iPad left on an out-of-date page is the
    // area of the sheet it is SHOWN on (the proof's page is written into
    // it once, when the job is opened -- Project._waSettle -- and the
    // desktop finds it there); its page is not rewritten here.
    const aid = idStr(r.area_id);
    const pg = placed && placed.has(aid) ? placed.get(aid) : p.n;
    if (!Object.prototype.hasOwnProperty.call(oldLabels, String(pg))) return r;
    const was = oldLabels[String(pg)];
    const now = sheetLabelRaw(md, pg);
    if (now === was) return r;
    if (idStr(r.sheet_label) !== was) return r;
    n += 1;
    return { ...r, sheet_label: now };
  });
  if (n) md.work_areas = out;
  return n;
}

/** Delete Sheet's words about the work areas on sheet `idx` -- they go with
 *  it -- or ''. (desktop _work_area_page_words) The desktop names every
 *  record of the sheet, each proven on open; the iPad names the records its
 *  delete will remove: `judge` = the sheetDeleteJudge the delete itself
 *  uses, so the question and the delete never disagree. With no judge,
 *  every record of the sheet (the desktop's words on a proven job). */
export function workAreaPageWords(md, measurements, idx, judge = null) {
  const recs = areaRecords(md).filter(r => (judge ? judge(r) === 'goes' : r.page === idx));
  if (!recs.length) return '';
  const parts = recs.map(r => {
    const n = (measurements?.[idx] || []).filter(m => isDict(m) && isTakeoffType(m)
      && !m.group_child && workAreaOf(m) === r.area_id).length;
    return r.label + (n ? ` (${n} item${n === 1 ? '' : 's'})` : '');
  });
  const one = recs.length === 1;
  return `Work area${one ? '' : 's'} ${parts.join(', ')} ${one ? 'is' : 'are'} on it and `
    + `${one ? 'goes' : 'go'} with it.`;
}

/** What opening a job with work areas says of them here, or ''. Only the
 *  areas of the takeoff the iPad shows (Main: list_id '', or one the job
 *  has no takeoff for, as the desktop's heal reads it) -- an area of a
 *  takeoff it hides does not show here at all, and takeoffsOpenWords says
 *  that takeoff is not shown. */
export function workAreasOpenWords(md, { pageCount, proof = null } = {}) {
  const others = new Set(takeoffLists(md).map(r => r.list_id));
  // The areas the iPad shows: a record whose sheet is not in the job is no
  // area (the desktop's heal drops it before it says this), and with the
  // proof (workAreaProof) each one on the sheet the proof places it on.
  const regs = webAreaRecords(md, pageCount, proof).filter(r => !others.has(r.list_id));
  const lost = unprovenWorkAreas(md, proof).filter(x => !others.has(x.rec.list_id) && x.why !== 'need');
  const said = [];
  if (regs.length) {
    const sheets = new Set(regs.map(r => r.page)).size;
    const one = regs.length === 1;
    // T1 (v37 R6): the desktop's own words (_work_area_open_words, the
    // areas of the takeoff on screen), with the iPad's double-tap.
    said.push(`This job has ${regs.length} work area${one ? '' : 's'} (${sheets} sheet${sheets === 1 ? '' : 's'}). `
      + 'Double-tap an outline to work in one.');
  }
  if (lost.length) said.push(unprovenWords(lost));
  return said.join(' ');
}

/** What the iPad says of the areas it cannot place (unprovenWorkAreas): it
 *  does not show them, and their work is shown as ordinary work; the
 *  desktop checks them when it opens the job. '' for none. */
export function unprovenWords(lost) {
  if (!lost || !lost.length) return '';
  const names = lost.map(x => {
    const lab = classStrip(x.rec.sheet_label === undefined || x.rec.sheet_label === null ? '' : String(x.rec.sheet_label));
    return lab ? `${x.rec.label} (sheet ${lab})` : x.rec.label;
  });
  const one = names.length === 1;
  const list = one ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `Work area${one ? '' : 's'} ${list} could not be matched to ${one ? 'its sheet' : 'their sheets'} here, `
    + `so ${one ? 'it is' : 'they are'} not shown and ${one ? 'its' : 'their'} work shows as ordinary work — `
    + 'open the job on the desktop to check.';
}

/** A sheet's true pixel size [w, h] from the page store -- the PNG's own,
 *  read from its head (headerSize: a few KB, never the whole sheet), then
 *  nativeSize, a full decode (pageSize) only when that is not known; null
 *  when none answers. Never a reduced copy's size. (desktop
 *  _sheet_px_size: the image's own size) */
export async function sheetPxSize(pages, i) {
  let nat = null;
  if (typeof pages.headerSize === 'function') {
    try { nat = await pages.headerSize(i); } catch { nat = null; }
  }
  if (!nat || !nat.width || !nat.height) {
    try { nat = await pages.nativeSize(i); } catch { nat = null; }
  }
  if (!nat || !nat.width || !nat.height) {
    try { nat = await pages.pageSize(i); } catch { nat = null; }
  }
  if (!nat || !nat.width || !nat.height) return null;
  return [Math.round(nat.width), Math.round(nat.height)];
}

// ════════════════════════════════════════════════════════════════════════
// T1 (v37 round R6): SEE AND WORK IN the desktop's areas.
//
// The iPad does not draw, rename or delete an area (that is the desktop's,
// v38 at the earliest). It shows them -- a dashed outline and a name tag on
// their sheet -- and lets him go into one: the rest of the sheet greys, every
// other piece of work is hidden, and what he makes is filed in it. Which
// area he is in is VIEW state (ToolController.activeWorkArea): never saved,
// never an undo level, and a job always opens outside every area.
//
// The desktop's own rules this ports, by name (each diffed against the
// desktop's own lines in tests/work-areas-view.mjs):
//   workAreaShows / workAreaMarkShows      work_area_shows / work_area_mark_shows
//   inListing                              GLPageWidget.in_listing
//   polygonAreaPx                          polygon_area_px
//   outlinesHere / workAreaAt              GLPageWidget.outlines_here / work_area_at
//   workAreaPainted                        GLPageWidget._work_area_painted
//   coversArea                             GLPageWidget._covers_area
//   workAreaStore / workAreaKeep           PDFCacheViewer.work_area_store / _work_area_keep
//   workAreaItems                          PDFCacheViewer._work_area_items
//   areasTouched                           GLPageWidget._areas_touched (its picture)
//   undoAreaWant                           PDFCacheViewer._undo_followed_area (whom it follows)
//   enterWords / leaveWords / undoAreaWords  the sentences of enter_work_area,
//                                          leave_work_area, _undo_followed_area
// ════════════════════════════════════════════════════════════════════════

/** THE work-area predicate: does this piece of work show in the view he is
 *  in (`active`, '' = none)? A takeoff item of an area is LISTED in the
 *  normal view (in the takeoff's totals) but PAINTED only in its area; a
 *  mark in no area is on screen in every area. Painted == tappable ==
 *  deletable == joinable. (desktop work_area_shows) */
export function workAreaShows(x, active, painted = true, known = null) {
  const tag = knownTag(x, known);
  const a = idStr(active);
  if (takeoffListScoped(x)) {
    if (!a) return painted ? tag === '' : true;
    return tag === a;
  }
  return tag === '' || (!!a && tag === a);
}

/** workAreaShows for MARKUP (an annotations entry): in no area, or in the
 *  one he is in. Never a takeoff test. (desktop work_area_mark_shows) */
export function workAreaMarkShows(a, active, known = null) {
  const tag = knownTag(a, known);
  const act = idStr(active);
  return tag === '' || (!!act && tag === act);
}

/** Is this item in the Items list he is looking at: in his takeoff and, in
 *  an area, in that area (`inList` = the takeoff test). (desktop in_listing) */
export function inListing(m, active, inList = () => true, known = null) {
  return !!inList(m) && workAreaShows(m, active, false, known);
}

/** The work area a piece of work is in, as the iPad's view reads it: its
 *  tag, when `known` (a Set of the area ids the iPad shows) names it -- a
 *  tag naming no area shown is ordinary work, as the desktop's heal makes
 *  it on open (a record it drops), or as the iPad must show it while it
 *  cannot place the record (workAreaProof). `known` null: the tag as it is. */
export function knownTag(x, known = null) {
  const t = workAreaOf(x);
  return known && t && !known.has(t) ? '' : t;
}

/** The shoelace area in px², summed in the desktop's order (polygon_area_px),
 *  so "the smallest area wins" ties the way it does there. */
export function polygonAreaPx(points) {
  const n = (points || []).length;
  if (n < 3) return 0;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += points[i][0] * points[j][1];
    area -= points[j][0] * points[i][1];
  }
  return Math.abs(area) / 2;
}

/** The desktop's _point_in_polygon (ray casting), its own arithmetic. */
export function pointInOutline(x, y, polygon) {
  const n = polygon.length;
  let inside = false;
  if (!n) return false;
  let [px, py] = polygon[n - 1];
  for (const [qx, qy] of polygon) {
    if (((qy > y) !== (py > y)) && (x < (px - qx) * (y - qy) / (py - qy + 1e-12) + qx)) {
      inside = !inside;
    }
    px = qx; py = qy;
  }
  return inside;
}

/**
 * The grey is a focus, not a fence: a new takeoff shape filed in the area
 * he is in is filed there even when most of it lies outside the outline --
 * and said. The words added to the status line when more than half of
 * `item`'s points lie outside `rec`'s outline on its sheet `page`, else ''.
 * (desktop _note_outside_area, its own test and words)
 */
export function outsideAreaWords(rec, page, item) {
  if (!isDict(rec) || !isDict(item)) return '';
  const p = pyInt(rec.page);
  if (!p.ok || p.n !== page) return '';
  const poly = workAreaPoints(rec);
  const pts = (Array.isArray(item.points) ? item.points : []).filter(q => Array.isArray(q) && q.length >= 2);
  if (!poly.length || !pts.length) return '';
  let out = 0;
  for (const q of pts) {
    const x = pyFloat(q[0]), y = pyFloat(q[1]);
    if (x === null || y === null) return '';        // (the desktop's float() raises: nothing said)
    if (!pointInOutline(x, y, poly)) out += 1;
  }
  if (out * 2 <= pts.length) return '';
  return ` · Most of this shape is outside work area ${rec.label || ''} (it is still in the area).`;
}

/** The job's areas as the iPad works with them: areaRecords, with the
 *  desktop heal's rule 1 -- a record whose sheet the job does not have is
 *  no area, and a takeoff the job does not have is Main (list_id ''). */
export function webAreaRecords(md, pageCount, proof = null) {
  const lids = new Set(['', ...takeoffLists(md).map(r => r.list_id)]);
  const out = [];
  for (const r of areaRecords(md)) {
    // With the desktop's proof (workAreaProof): only a record it places,
    // on the sheet it places it on (Project._waSettle writes that page
    // into the record once, as the desktop's open-time proof does).
    if (proof) {
      const v = proof.get(r.area_id);
      if (!(v && typeof v === 'object' && Number.isInteger(v.page))) continue;
      r.page = v.page;
    }
    if (pageCount !== undefined && !(r.page >= 0 && r.page < pageCount)) continue;
    if (!lids.has(r.list_id)) r.list_id = '';
    out.push(r);
  }
  return out;
}

/** The record of area `id` among `recs`, or null. */
export function workAreaRecord(recs, id) {
  const aid = idStr(id);
  if (!aid) return null;
  return (recs || []).find(r => idStr(r.area_id) === aid) || null;
}

/** The record of the area he is in, when its wash belongs on the drawing on
 *  screen (its sheet, paper that fits); else null. (desktop
 *  _work_area_painted) */
export function workAreaPainted(recs, { active = '', page = -1, paperOk = true } = {}) {
  const aid = idStr(active);
  if (!aid) return null;
  const r = workAreaRecord(recs, aid);
  if (!r) return null;
  const p = pyInt(r.page);
  if (!p.ok || p.n !== page) return null;
  if (!paperOk) return null;
  return workAreaPoints(r).length >= 3 ? r : null;
}

/** The areas whose outlines the normal view draws on sheet `page`: his
 *  takeoff's (`listId`), when the paper fits; none while he is in one.
 *  (desktop outlines_here) */
export function outlinesHere(recs, { active = '', page = -1, listId = '', paperOk = true } = {}) {
  if (idStr(active) || !paperOk) return [];
  const out = [];
  for (const r of recs || []) {
    const p = pyInt(r.page);
    if (!p.ok || p.n !== page) continue;
    if (idStr(r.list_id) !== listId) continue;
    if (workAreaPoints(r).length >= 3) out.push(r);
  }
  return out;
}

/** The smallest of `outlines` holding sheet point (px, py): its id, or ''.
 *  (desktop work_area_at) */
export function workAreaAt(outlines, px, py) {
  let best = '';
  let bestA = null;
  for (const r of outlines || []) {
    const pts = workAreaPoints(r);
    if (pointInOutline(px, py, pts)) {
      const a = Math.abs(polygonAreaPx(pts));
      if (bestA === null || a < bestA) { best = idStr(r.area_id); bestA = a; }
    }
  }
  return best;
}

/** Item types whose INSIDE is tappable (a fill), not only their line.
 *  (desktop GLPageWidget._FILL_TYPES) */
export const FILL_TYPES = Object.freeze(['area', 'slope_area', 'grid', 'tile']);

function distSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Does this hit lose to the work area under the finger? Only the INSIDE
 * (`vertex` -1) of a filled shape BIGGER than the area (`ownPx2`) does -- a
 * floor traced round the whole house. A corner, a count, a line, a note, a
 * shape smaller than the area, or the bigger shape's own line all win.
 * `screen` = [x, y] of the finger on screen; `origin` = [ox, oy] where the
 * sheet's (0, 0) is on screen; `zoom`; `reach` = 7 x the UI scale.
 * (desktop GLPageWidget._covers_area)
 */
export function coversArea(m, vertex, screen, ownPx2, { origin, zoom, reach }) {
  if (vertex !== -1 || !FILL_TYPES.includes(String(m?.type || ''))) return false;
  const pts = m.points || [];
  if (pts.length < 3) return false;
  if (!origin) return false;
  const [ox, oy] = origin;
  const [mx, my] = screen;
  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[i], p2 = pts[(i + 1) % pts.length];
    if (distSeg(mx, my, ox + p1[0] * zoom, oy + p1[1] * zoom, ox + p2[0] * zoom, oy + p2[1] * zoom) <= reach) {
      return false;
    }
  }
  return Math.abs(polygonAreaPx(pts)) > ownPx2;
}

/** An outline in screen points: `toScreen(x, y)` -> [sx, sy]. */
export function areaScreenPoints(rec, toScreen) {
  return workAreaPoints(rec).map(([x, y]) => toScreen(x, y));
}

/** Screen px between an outline and its name tag (desktop AREA_TAG_GAP). */
export const AREA_TAG_GAP = 4;

/**
 * Where an area's name tag sits on screen, [left, top, w, h], or null: just
 * ABOVE the outline's top-left edge, or INSIDE its top-left corner when the
 * canvas has no room above; never a sliver at the right edge; none for an
 * outline wholly off the canvas. The one place paint and the tap rule both
 * ask. `size` = [w, h] of the tag (the renderer measures its text).
 * (desktop GLPageWidget._area_tag_box)
 */
export function areaTagBox(spts, size, canvas) {
  if (!spts || spts.length < 3) return null;
  const [w, h] = size;
  const g = AREA_TAG_GAP;
  const cw = Math.max(canvas[0], 1), ch = Math.max(canvas[1], 1);
  const xs = spts.map(s => s[0]), ys = spts.map(s => s[1]);
  const left = Math.min(...xs), right = Math.max(...xs);
  const top = Math.min(...ys), bot = Math.max(...ys);
  if (right < 0 || left > cw || bot < 0 || top > ch) return null;
  let tx, ty;
  if (top - g - h >= 0) { tx = Math.max(left, 0); ty = top - g - h; }
  else { tx = Math.max(left, 0) + g; ty = Math.max(top, 0) + g; }
  tx = Math.max(Math.min(tx, cw - w), 0);
  return [tx, ty, w, h];
}

/**
 * Who a double-tap, a long press or the hover in Pan is for, while outlines
 * are drawn (the normal view): {area, how, item, vertex, passed}.
 *   (a) an outline's name tag or its line is always the AREA's;
 *   (b) inside an outline the smaller target wins: an item smaller than the
 *       area -- or a point, a count, a line -- is the ITEM's; one bigger
 *       than the area (a floor round the house) loses to it, and whatever
 *       is under THAT is asked next. `passed` = the items the area won over.
 * In an area, or with no outline here, it is the plain hit test (area '').
 * `ctx`: {active, outlines, page: [x, y] sheet point, screen: [x, y],
 *  tagBoxes: Map(area id -> [l, t, w, h]) as painted, toScreen, origin,
 *  zoom, reach, hitTest(skip:Set) -> {item, vertexIndex} | null}.
 * (desktop GLPageWidget.pan_click_target)
 */
export function panTapTarget(ctx) {
  const plain = () => {
    const h = ctx.hitTest(new Set());
    return { area: '', how: '', item: h ? h.item : null, vertex: h ? h.vertexIndex : -1, passed: [] };
  };
  if (idStr(ctx.active) || !(ctx.outlines || []).length) return plain();
  const [mx, my] = ctx.screen;
  const under = () => {
    const out = [], skip = new Set();
    for (let i = 0; i < 8; i++) {
      const h = ctx.hitTest(skip);
      if (!h) break;
      out.push([h.item, h.vertexIndex]);
      skip.add(h.item);
    }
    return out;
  };
  // (a) a tag or a line, the smallest area when two qualify
  let best = '', bestA = null, bestHow = '';
  for (const r of ctx.outlines) {
    let how = '';
    const box = ctx.tagBoxes?.get(idStr(r.area_id));
    if (box && box[0] <= mx && mx <= box[0] + box[2] && box[1] <= my && my <= box[1] + box[3]) how = 'tag';
    else {
      const s = areaScreenPoints(r, ctx.toScreen);
      for (let i = 0; i < s.length; i++) {
        const a = s[i], b = s[(i + 1) % s.length];
        if (distSeg(mx, my, a[0], a[1], b[0], b[1]) <= ctx.reach) { how = 'line'; break; }
      }
    }
    if (how) {
      const ar = Math.abs(polygonAreaPx(workAreaPoints(r)));
      if (bestA === null || ar < bestA) { best = idStr(r.area_id); bestA = ar; bestHow = how; }
    }
  }
  if (best) return { area: best, how: bestHow, item: null, vertex: -1, passed: under() };
  // (b) inside
  const aid = workAreaAt(ctx.outlines, ctx.page[0], ctx.page[1]);
  if (!aid) return plain();
  const rec = workAreaRecord(ctx.outlines, aid);
  const own = rec ? Math.abs(polygonAreaPx(workAreaPoints(rec))) : 0;
  const skip = new Set(), passed = [];
  for (let i = 0; i < 64; i++) {
    const h = ctx.hitTest(skip);
    if (!h) break;
    if (!coversArea(h.item, h.vertexIndex, ctx.screen, own,
      { origin: ctx.origin, zoom: ctx.zoom, reach: ctx.reach })) {
      return { area: '', how: '', item: h.item, vertex: h.vertexIndex, passed: [] };
    }
    passed.push([h.item, h.vertexIndex]);
    skip.add(h.item);
  }
  return { area: aid, how: 'inside', item: null, vertex: -1, passed };
}

/** [[page, item]] -- the items of one area, each once, by its main shape.
 *  (desktop _work_area_items) */
export function workAreaItems(measurements, areaId) {
  const aid = idStr(areaId);
  const out = [];
  for (const [k, lst] of Object.entries(measurements || {})) {
    for (const m of lst || []) {
      if (isDict(m) && isTakeoffType(m) && !m.group_child && workAreaOf(m) === aid) out.push([Number(k), m]);
    }
  }
  return out;
}

/** {page: [items]} of ONE area out of a takeoff's store: only the work filed
 *  in it -- the same item objects. (desktop work_area_store) */
export function workAreaStore(store, areaId) {
  const aid = idStr(areaId);
  const out = {};
  for (const [pg, lst] of Object.entries(store || {})) {
    out[pg] = Array.isArray(lst) ? lst.filter(m => workAreaOf(m) === aid) : lst;
  }
  return out;
}

/** A counted filter keep(page, m) with one area composed in; .book / .run /
 *  .waiting handed on. (desktop _work_area_keep) */
export function workAreaKeep(keep, areaId) {
  const aid = idStr(areaId);
  const kept = (pg, m) => workAreaOf(m) === aid && keep(pg, m);
  for (const a of ['book', 'run', 'waiting']) if (keep && a in keep) kept[a] = keep[a];
  return kept;
}

/** The items "Show the rest faded" paints in grey: the shapes of his takeoff
 *  on this drawing the view hides. Never tapped. (desktop _faded_rest_items;
 *  `shown(m)` = on this drawing, visible, in his takeoff; `inView(m)` the
 *  canvas test) */
export function fadedRestItems(items, { shown, inView }) {
  return (items || []).filter(m => isDict(m) && takeoffListScoped(m) && m.type !== 'group'
    && shown(m) && !inView(m));
}

// a stable text of a value, keys sorted (Python's json.dumps(sort_keys=True)
// as far as a comparison of two pictures of one store needs)
function stableText(v) {
  return JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.keys(x).sort().map(key => [key, x[key]])) : x));
}

/**
 * The areas whose work differs between two pictures of the job (now, and
 * the undo picture about to be put back): '' for a takeoff item in no area;
 * an area's id for its items AND its own marks. Job marks (markup in no
 * area) name none. A Set. (desktop GLPageWidget._areas_touched)
 */
export function areasTouched(measNow, annNow, measThen, annThen) {
  const picture = (meas, ann) => {
    const out = new Map();
    const add = key => out.set(key, (out.get(key) || 0) + 1);
    for (const lst of Object.values(meas || {})) {
      for (const m of lst || []) {
        if (!isDict(m)) continue;
        const a = workAreaOf(m);
        if (!a && !takeoffListScoped(m)) continue;
        add(`${a}\u0000${stableText(m)}`);
      }
    }
    for (const lst of Object.values(ann || {})) {
      for (const e of lst || []) {
        if (isDict(e) && workAreaOf(e)) add(`${workAreaOf(e)}\u0000${stableText(e)}`);
      }
    }
    return out;
  };
  const now = picture(measNow, annNow), then = picture(measThen, annThen);
  const touched = new Set();
  const diff = (a, b) => {
    for (const [k, n] of a) if (n > (b.get(k) || 0)) touched.add(k.slice(0, k.indexOf('\u0000')));
  };
  diff(now, then);
  diff(then, now);
  return touched;
}

/**
 * Whom an undo or redo follows: the area id to go into, '' to leave the
 * area he is in, or null to stay. `touched` = areasTouched (null: not
 * known); `madeArea` = the area the step was made in (null: not known);
 * `exists(id)` = is that area in the job. (desktop _undo_followed_area,
 * its choice; the drawing of a boundary being traced is the caller's)
 */
export function undoAreaWant(touched, madeArea, active, exists) {
  if (!touched || touched.size !== 1) return null;
  const act = idStr(active);
  let want;
  if (madeArea !== null && madeArea !== undefined && (madeArea === '' || exists(madeArea))) want = madeArea;
  else want = [...touched][0];
  if (want === act) return null;
  if (want && !exists(want)) return null;
  return want;
}

const plural = (n, one, many) => (n === 1 ? one : many);

/** What going in says. `where` = the sheet's words (+ ", takeoff X" in a job
 *  of several takeoffs); `n` = its items; `putDown` = a shape being traced
 *  was put down. (desktop enter_work_area's sentence) */
export function enterWords({ label, where, n, putDown = false, fell = '' }) {
  let text = `Working in work area ${label} (${where}) — `
    + `${n ? `${n} item${plural(n, '', 's')}` : 'nothing in it yet'}. `
    + 'The rest of the sheet is greyed and other work is hidden.';
  if (putDown) text = `The shape you were drawing was put down. ${text}`;
  if (fell) text += ` ${fell}`;
  return text;
}

/**
 * What leaving says, by why (desktop leave_work_area's sentences, with the
 * iPad's "double-tap" for the desktop's "double-click"):
 *   null    his choice (the bar's Leave, the long-press menu)
 *   'sheet' he went to another sheet ('page': a sheet op took him there;
 *           `line` = what the status line said)
 *   'paper' a drawing of the sheet on other paper
 *   'gone' / 'deleted' / 'undone'
 * {name, n, sheet, here, line, putDown, deletedSheet}
 */
export function leaveWords(why, { name, n = 0, sheet = '', here = '', line = '', putDown = false,
  deletedSheet = '' } = {}) {
  const nm = name || 'the work area';
  const lead = line ? `${line} ` : '';
  let text;
  if (why === 'sheet') {
    text = `You went to sheet ${here}, so you left work area ${nm}. Double-tap inside it on ${sheet} to go back.`;
  } else if (why === 'paper') {
    text = `This drawing of ${sheet} is on different paper, so you left work area ${nm}.`;
  } else if (why === 'page') {
    text = `${lead}You are on sheet ${here} now, so you left work area ${nm} — double-tap inside it on ${sheet} to go back.`;
  } else if (why === 'takeoff') {
    text = `You left work area ${nm}.`;
  } else if (why === 'gone') {
    text = `Work area ${nm} is gone, so you left it.`;
  } else if (why === 'deleted') {
    text = `${lead}Sheet ${deletedSheet || 'it'} was deleted, and work area ${nm} with it.`;
  } else if (why === 'undone') {
    text = `Work area ${nm} was undone.`;
  } else {
    text = `Left work area ${nm} — ${n ? `its ${n} item${plural(n, '', 's')} show${plural(n, 's', '')}`
      : 'what you make in it shows'} only inside it. Double-tap inside it to go back.`;
  }
  if (putDown) text = `The shape you were drawing was put down. ${text}`;
  return text;
}

/** The two sheets a leave names: the area's (`recPage`, null when it is
 *  gone) and the one he is on -- told apart by page number when they share
 *  a number (a Duplicate Page). `words(page)` = the sheet's words. */
export function leavePlaceWords(recPage, currentPage, words) {
  let sheet = recPage === null || recPage === undefined ? '' : words(recPage);
  let here = words(currentPage);
  if (sheet && here === sheet && currentPage !== recPage) {
    here = `${here} (page ${currentPage + 1})`;
    sheet = `${sheet} (page ${recPage + 1})`;
  }
  return { sheet, here };
}

/** What an undo or redo that took him into or out of an area says.
 *  `line` = what the status line said of the step. (desktop
 *  _undo_followed_area's sentences; the takeoff switch never happens here) */
export function undoAreaWords(direction, want, { label = '', left = '', line = '', fell = '' } = {}) {
  const verb = direction === 'undo' ? 'Undone' : 'Redone';
  let rest = String(line || '').trim();
  if (rest.startsWith(verb)) rest = rest.slice(verb.length).replace(/^[ .:—-]+/, '');
  let text;
  if (want) {
    text = `${verb} in work area ${label}${rest ? ` — ${rest}` : '.'}`;
    if (!text.endsWith('.')) text += '.';
    text += ' You are in it now.';
    if (fell) text += ` ${fell}`;
  } else {
    text = `${verb} outside work area ${left || 'the work area'}${rest ? ` — ${rest}` : '.'}`;
    if (!text.endsWith('.')) text += '.';
    text += ' You left the area to see it.';
  }
  return text;
}

/**
 * The area new work made now is filed in, or '': the one he is in, when it
 * is an area of Main (the iPad's takeoff: heal rule 4) and the work goes on
 * its sheet or on no sheet (rule 6). Called by the store's two writers
 * (Project.addItem / addAnnotation); setWorkArea then pops it off a callout
 * pin or an overlay picture (rule 3).
 */
export function newWorkAreaFor(md, pageCount, active, pageKey, standalonePage, recs = null) {
  const aid = idStr(active);
  if (!aid) return '';
  // `recs`: the records as the iPad shows them (Project.workAreasShown:
  // each on the sheet the desktop's proof places it on)
  const rec = workAreaRecord(recs || webAreaRecords(md, pageCount), aid);
  if (!rec || rec.list_id !== '') return '';
  const k = Number(pageKey);
  return (k === rec.page || k === standalonePage) ? aid : '';
}

// ════════════════════════════════════════════════════════════════════════
// THE ITEMS LIST'S AREA ROW AND AN AREA'S REPORT (v37 round R6b). The
// desktop's own members, by name (held to them in tests/work-areas-view.mjs):
//   workAreaPanelRows          PDFCacheViewer._work_area_rows_for_panel
//   areaRowText / areaComboRgb TakeoffItemsPanel._sync_work_area_row
//   areaChipRgb / areaChipTip  TakeoffItemsPanel._item_row's work-area chip
//   emptyAreaWords             TakeoffItemsPanel.refresh's empty area
//   filterFallbackWords        PDFCacheViewer._filter_fallback_words
//   areaReportName             PDFCacheViewer._open_report's takeoff_name
//   offersAreaGrouping         ReportCenterDialog's "Group: Work Area → Trade"
// ════════════════════════════════════════════════════════════════════════

/** Python's order of two strings: by code point. */
function cmpCodePoint(a, b) {
  if (a === b) return 0;
  const x = [...a], y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0) - y[i].codePointAt(0);
    if (d) return d < 0 ? -1 : 1;
  }
  return x.length - y.length;
}

/**
 * The AREA row's rows: the areas of takeoff `listId`, in sheet order then
 * name (in any capitals), each [area id, name, the sheet's words, how many
 * items, [r, g, b]]. `recs` = the records as the iPad shows them;
 * `sheetWords(page)` = the sheet's words. (desktop _work_area_rows_for_panel)
 */
export function workAreaPanelRows(recs, listId, measurements, sheetWords) {
  const lid = idStr(listId);
  const mine = (recs || []).filter(r => idStr(r.list_id) === lid)
    .map(r => [r, pyCasefold(String(r.label))]);
  mine.sort((a, b) => (a[0].page - b[0].page) || cmpCodePoint(a[1], b[1]));
  return mine.map(([r]) => [r.area_id, r.label, sheetWords(r.page),
    workAreaItems(measurements, r.area_id).length, workAreaColour(r.color)]);
}

/** A row's words in the AREA chooser: "Stairs · A2.1 · 3 items". */
export function areaRowText(label, sheet, n) {
  return `${label} · ${sheet} · ${n} item${n === 1 ? '' : 's'}`;
}

/** The chooser's colour of an area, 0..255 each, as the desktop's combo
 *  paints it (QColor(int(r * 255), ...): cut, not rounded). */
export function areaComboRgb(rgb) {
  return rgb.slice(0, 3).map(v => Math.trunc(v * 255));
}

/** The list's chip colour of an area, 0..255 each, as the desktop's row
 *  paints it (int(round(v * 255)): rounded half to even). */
export function areaChipRgb(rgb) {
  return rgb.slice(0, 3).map(v => pyRoundInt(v * 255));
}

/** The chip's words: an item of an area, listed in the whole takeoff but
 *  drawn only inside its area (the desktop's, with the iPad's double-tap). */
export function areaChipTip(label, sheet) {
  return `In work area ${label} (${sheet}) — drawn only inside it.\nDouble-tap to work in it.`;
}

/** What an empty list says inside an area: it must not read as a lost job. */
export function emptyAreaWords(label) {
  return `Nothing in work area ${label} yet.\n\nWhat you draw here is filed in it. The rest of the `
    + 'takeoff is hidden while you work in this area — Leave (on the drawing) brings it back.';
}

/** A floor or group filter the list had to let go of (the area, `name`
 *  "Work area Stairs", has nothing under it), said -- in silence the list
 *  reads as items gone. `fell` = [[which, value]]. '' for none.
 *  (desktop _filter_fallback_words) */
export function filterFallbackWords(fell, name) {
  const bits = [];
  for (const [which, val] of fell || []) {
    if (which === 'floor') {
      bits.push(`${name} has nothing on the floor “${val || 'No Floor Level'}”, so the list shows All Floors`);
    } else {
      bits.push(`${name} has nothing in the group “${val || 'Uncategorized'}”, so the list shows All Groups`);
    }
  }
  return bits.length ? `${bits.join('; ')}.` : '';
}

/** The name an area's report goes by -- in its titles, its header and its
 *  file names: "Work area Stairs", and the takeoff's name before it in a job
 *  of several takeoffs ("House · Work area Stairs"). (desktop _open_report) */
export function areaReportName(label, takeoffLabel = null) {
  const nm = `Work area ${label}`;
  return takeoffLabel ? `${takeoffLabel} · ${nm}` : nm;
}

/** Does the Report Center offer "Group: Work Area → Trade": the job has
 *  areas (`names`, {area id: name}) and the store it reports has work in
 *  one of them? (desktop ReportCenterDialog.__init__) */
export function offersAreaGrouping(store, names) {
  if (!names || !Object.keys(names).length) return false;
  for (const lst of Object.values(store || {})) {
    if (!Array.isArray(lst)) continue;
    for (const m of lst) if (isDict(m) && Object.prototype.hasOwnProperty.call(names, workAreaOf(m))) return true;
  }
  return false;
}
