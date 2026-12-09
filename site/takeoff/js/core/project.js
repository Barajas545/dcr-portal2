// project.js — the whole document, and every edit that can be undone.
//
// STORAGE MODEL (identical to the desktop app, so files round-trip):
//
//   measurements  { pageKey: [item, …] }   takeoff work — what gets estimated
//   annotations   { pageKey: [annot, …] }  markup — text, images, CAD entities
//
// A pageKey is a page index, or STANDALONE_PAGE for work that belongs to the
// job rather than to any one sheet. Page inserts, deletes and reorders shift
// the numeric keys and must carry the standalone bucket through untouched.
//
// THE TAKEOFF TREE IS NOT STORED. Floor / category / sub-category grouping is
// derived at display time from three string fields on each item —
// floor_level, category, sub_category — ordered by sort_order. There is no
// separate tree structure to keep in sync, and adding one would be a bug.
//
// UNDO is a snapshot of the two stores plus the page order. A snapshot cannot
// go stale the way an inverse-operation log does when two features touch the
// same item. It is a deep copy that SHARES STRINGS (copySharingStrings): the
// stores carry the desktop's CAD pictures as base64, and copying those on
// every edit is what ran out of memory.

import {
  STANDALONE_PAGE, shiftPageKey, comparePageKeys, intKeyed,
} from './takeoff-file.js';
import { DEFAULT_DPI, DEFAULT_PPF, scaleLabelFor, ppfOfScaleLabel } from './units.js';
import { polygonArea, pathLength } from './geom.js';
import { shapeOwn } from './measure.js';
import {
  remapPageIndices, insertMapper, deleteMapper, isTakeoffType, itemRevId,
} from './revisions.js';
import { CountingModel, pySum } from './counting.js';
import { setTakeoffList, takeoffListOf, WEB_TAKEOFF } from './takeoff-lists.js';
import { pinFloorRoomEdits, isFramed, framedChangeWords } from './framing-lines.js';
import {
  setWorkArea, workAreaOf, sheetLabelRaw, sheetDeleteJudge,
  dropWorkAreaTags, restampSheetLabels, areaRecords, newWorkAreaFor, areasTouched,
  webAreaRecords, workAreaProof, writeProvenPages, workAreaMoveFact,
} from './work-areas.js';

export { STANDALONE_PAGE };

const UNDO_DEPTH = 60;

/** Item types the takeoff panel and the estimate never include. */
// 'ref_distance' is the desktop's reference distance: a one-off
// measurement at a scale of its own, taken to read a detail without
// recalibrating the sheet. It is never a quantity, and this build
// opens the same files, so it must never be one here either.
// 'group' is the desktop's Group container: it holds items and is never
// bought. The same set as revisions.js isTakeoffType asks (NON_TAKEOFF plus
// the Measure ruler), so the panel, the reports and the totals agree.
export const NON_TAKEOFF_TYPES = new Set(['distance', 'textnote', 'page_ref', 'pitch', 'ref_distance', 'group']);

/** Every item type the canvas can hold. */
export const ITEM_TYPES = [
  'distance', 'area', 'slope_area', 'pitch', 'polyline', 'count',
  'window', 'door', 'linear_count', 'grid', 'tile', 'page_ref', 'textnote',
  // Drawn, saved, selected, dragged and deleted like anything else on the
  // sheet — just never counted. Leaving it out of this list did not keep the
  // files away; it only meant nothing here was written expecting one.
  'ref_distance',
];

// IDENTITY. The desktop format has NO id on a measurement item — Python uses
// object identity and the file carries nothing. So this build assigns `_uid` at
// load, uses it everywhere in the UI, and STRIPS IT ON SAVE.
//
// Persisting an invented id would be worse than useless: the desktop app's
// copy/paste and Add Shape both deep-copy an item, which would put two items
// carrying the same id back into a file this app then opens. Selection,
// deletion and the properties dialog would all address the wrong one.
let idCounter = 0;
/** A stable runtime id. Never reused within a session, never written to disk. */
export function newId(prefix = 'i') {
  idCounter += 1;
  const rand = Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}${rand}`;
}

// Keys this app adds at load and must never write back.
//
// `ppf` in particular. It is tempting to persist the recovered scale, but the
// desktop app's Add Shape and paste both deep-copy an item — so a copy made
// there would carry a ppf from the sheet it came from while its value was
// computed on the sheet it landed on, and the two would disagree with nothing
// to say which is right. Recovering it fresh on every load from the item's own
// value and geometry is always self-consistent, and self-heals.
//
// That self-healing is the whole licence for stripping the key, so it has to
// hold for EVERY type whose value is a real-world measurement — the
// reference distance above all, whose stamp is the only record of a scale no
// sheet knows. It did not: recoverPpf had no case for it, so a save here
// wrote the line back without its ppf and the next open read a detail traced
// at 1" = 1 ft against the 1/4" plan it sits on. See the ref_distance case
// in recoverPpf, which is what makes stripping it safe here.
// Never `takeoff_list` (desktop 3.08: the takeoff an item is filed in) nor
// anything named like it: that tag is file data, kept byte for byte.
//
// ...and never a ppf the FILE had. The desktop stamps every shape it draws
// with the scale it was drawn at (_stamp_ppf), and since its floor rounds
// 4-6 that stamp is load-bearing: _framing_ppf reads it first, and every
// piece he placed on a framed floor or wall carries the scale it was placed
// at (floor anchors' ppf, a wall's wanc). A save here that dropped the
// stamp sent the desktop to the scale LABEL, which is written to one
// decimal ('37.5 px/ft') -- a shade off on a calibrated sheet -- and the
// desktop then read the floor as pasted at another scale and stretched
// every piece and note by the ratio. This app already READS a file's ppf
// as the item's scale (_backfillItems recovers one only where there is
// none), so writing it back changes nothing here: the copy problem above
// is the desktop's own data, kept as it wrote it. The items whose file
// stamped one are remembered by _uid (Project._filePpf: a key on the item
// would be one more thing every copy and comparison had to know about; the
// _uid rides every undo copy and no copy made here keeps it); a ppf this app
// worked out (recovered, or the sheet's) is still never written.
//
// And the stamp is written back only while it is STILL the number the file
// had (the map keeps it per _uid). Nothing here changes an item's scale any
// more -- a new sheet scale is only for what is drawn next, as on the
// desktop -- but a stamp that did not agree with the value saved beside it
// would make the desktop re-measure the shape at the wrong scale on the
// first vertex grab (it reads the stamp first, _framing_ppf, and skips its
// own recovery for a stamped shape): an older build's 'Re-value everything'
// did exactly that to a 168 sq ft floor, which came back 45. So a stamp that
// is not the file's is still left off, and the desktop recovers the scale
// from the points and the value, which agree.
const RUNTIME_KEYS = ['_uid', 'ppf', 'ppf_recovered', 'scale_label', 'self_intersects'];

// A stamp that is a scale: a finite figure above zero. A 0, a word, or an
// endless one (1e999 and "Infinity" both read as Infinity) is no stamp.
const isPpf = p => Number.isFinite(Number(p)) && Number(p) > 0;

/** Deep copy of a store with every runtime-only key removed (a ppf kept
 *  for the items in `keepPpf`, a Map of _uid -> the file's own stamp, while
 *  the item's ppf still equals it). */
function stripRuntimeKeys(store, keepPpf = null) {
  const out = {};
  for (const [k, list] of Object.entries(store)) {
    if (!Array.isArray(list) || !list.length) continue;
    out[String(k)] = list.map(item => {
      const copy = { ...item };
      const keep = !!keepPpf && keepPpf.has(item._uid) && isPpf(item.ppf)
        && Number(item.ppf) === keepPpf.get(item._uid);
      for (const key of RUNTIME_KEYS) {
        if (key === 'ppf' && keep) continue;
        delete copy[key];
      }
      return copy;
    });
  }
  return out;
}

export class Project extends EventTarget {
  constructor() {
    super();
    // The work area he is in (desktop 3.11 work areas, v37): VIEW state,
    // owned by the canvas (ToolController.activeWorkArea) and only READ
    // here -- by the two writers, which file new work in it, and by every
    // undo level, which remembers where it was made. Never saved, never in
    // a snapshot. A Project with no canvas is in no area.
    this.workAreaNow = () => '';
    // A sheet's TRUE pixel size for the desktop's proof of where each work
    // area is (workAreaProof): p -> [w, h], null (could not be read) or
    // undefined (not read yet -- the app reads it and calls noteSheetSizes).
    // Set by the app, which has the page store; with none (a Project with
    // no sheets to read) the records are taken as they are.
    this.sheetSizeOf = null;
    this._waSizes = 0;
    this._waShown = null;
    this.reset();
  }

  /** A sheet size the proof asked for has been read: ask it again. */
  noteSheetSizes() { this._waSizes += 1; }

  /**
   * The work areas as the iPad shows them and files work in them: the
   * records (work-areas.js webAreaRecords), each on the sheet desktop
   * 3.11's open-time proof placed it on -- a record it cannot place yet, or
   * would drop, is not shown. Asked by every frame and every tap, so kept
   * until anything it reads changes (every edit moves changeCount; an undo
   * puts back new store objects; a sheet size read).
   *
   * The proof is the desktop's OPEN-time proof, and it is asked once per
   * area per job (_waSettle), as the desktop asks it once when it opens a
   * job: the sheet it finds is written into the record and the job marked
   * unsaved, and from then on the record is the truth -- a sheet operation
   * moves it (remapPageIndices), nothing else does. Asked again after every
   * edit, an area placed by its work moved to another sheet when its last
   * item was deleted, under his feet while he was in it, and the file kept
   * the stale page for the desktop to put it on the wrong sheet in silence
   * (v37 review WA-1).
   */
  workAreasShown() { return this._waProven().recs; }

  /** The proof itself (Map area id -> verdict), or null with no sizes hook. */
  workAreaProofNow() { return this._waProven().proof; }

  _waProven() {
    const md = this.metadata;
    const k = this._waShown;
    if (k && k.changes === this.changeCount && k.md === md && k.ms === this.measurements
        && k.an === this.annotations && k.pc === this.pageCount && k.sz === this._waSizes
        && k.hook === this.sheetSizeOf) return k;
    let recs = [];
    let proof = null;
    let moved = 0;
    if (md && Array.isArray(md.work_areas) && md.work_areas.length) {
      if (this.sheetSizeOf) ({ proof, moved } = this._waSettle(md));
      recs = webAreaRecords(md, this.pageCount, proof);
    }
    this._waShown = { changes: this.changeCount, md, ms: this.measurements, an: this.annotations,
      pc: this.pageCount, sz: this._waSizes, hook: this.sheetSizeOf, recs, proof,
      ids: new Set(recs.map(r => r.area_id)) };
    // Anything the proof put right is an edit the next save must keep
    // (desktop _work_area_sheet_proof: self._unsaved = True). No undo level.
    if (moved) {
      const shown = this._waShown;
      this.markDirty();
      shown.changes = this.changeCount;
    }
    return this._waShown;
  }

  /**
   * The proof's verdict on each record, asked of an area only until it has
   * one (_waFrozen, per job): {proof: Map id -> verdict, moved: count}. A
   * record placed on another sheet than its page says has that sheet
   * written into it -- and into every undo level that still holds the page
   * it said, so no Ctrl+Z puts the stale sheet back, and into any older
   * picture of the job the canvas still holds, when it comes back in
   * (_waCatchUp). One it cannot place ('check', 'gone') stays unshown for
   * the job, as it was; one waiting on a sheet size is asked again.
   */
  _waSettle(md) {
    const frozen = this._waFrozen;
    const recs = areaRecords(md);
    let asked = null;
    if (recs.some(r => !frozen.has(r.area_id))) {
      const hook = this.sheetSizeOf;
      asked = workAreaProof(md, this.measurements, this.annotations, this.pageCount, p => hook(p));
    }
    const proof = new Map();
    const moves = [];
    let at = -1;
    for (const r of recs) {
      at += 1;
      if (frozen.has(r.area_id)) {
        const v = frozen.get(r.area_id);
        proof.set(r.area_id, v === 'placed' ? { page: r.page } : v);
        continue;
      }
      const v = asked.get(r.area_id);
      if (v && typeof v === 'object' && Number.isInteger(v.page)) {
        frozen.set(r.area_id, 'placed');
        if (v.page !== r.page) {
          moves.push([r.area_id, r.page, v.page]);
          // ...and said, as the desktop says it (takeWorkAreaMoves)
          this._waMovedSaid.push(workAreaMoveFact(md, r.area_id, v.page, v.by, at));
        }
        proof.set(r.area_id, { page: v.page });
      } else if (v && typeof v === 'object') {
        proof.set(r.area_id, v);                 // {need}: asked again once read
      } else {
        frozen.set(r.area_id, v || 'gone');
        proof.set(r.area_id, v || 'gone');
      }
    }
    let moved = 0;
    if (moves.length) {
      moved = writeProvenPages(md, moves);
      this._waMoveLog.push(...moves);
      for (const step of [...this._undo, ...this._redo]) {
        if (step && step.state) this._waCatchUp(step.state, moves);
      }
      if (this._txSnapshot) this._waCatchUp(this._txSnapshot, moves);
    }
    return { proof, moved };
  }

  /**
   * A picture of the job (snapshot()) taken before the open-time proof
   * wrote an area's sheet gets the sheets written since -- the undo levels
   * when the proof writes them, and a picture the canvas holds while a
   * gesture is under way (a drag's, the eraser's: out of _waSettle's reach)
   * on its way back in, through pushUndo() or restore(). The sizes the
   * proof needs are read in the background, so a drag can straddle it; its
   * picture put back the stale sheet under a verdict never asked again, and
   * the area was drawn, entered, filed in and saved on the wrong sheet (v37
   * review R2-FTD-1). A picture taken AFTER a sheet was written is left as
   * it is: a sheet added or deleted since may have moved its record onto
   * the very page the proof moved it from. One this Project did not take
   * (another job's) gets `moves` alone, the old rule.
   */
  _waCatchUp(state, moves = null) {
    if (!state || !state.metadata) return;
    const log = this._waMoveLog;
    if (!this._waSnapGen.has(state)) {
      if (moves) writeProvenPages(state.metadata, moves);
      return;
    }
    const gen = this._waSnapGen.get(state);
    if (gen >= log.length) return;
    writeProvenPages(state.metadata, log.slice(gen));
    this._waSnapGen.set(state, log.length);
  }

  /**
   * The areas the open-time proof found on another sheet and wrote there
   * (_waSettle) that have not been said yet, in the job's order: handed
   * over once, for the sentence the job opens with -- the desktop says
   * "Work area X: its sheet A2 had moved — found it." when it opens the
   * job, and the job is unsaved because of it (work-areas.js
   * workAreaMovedWords). The proof is asked first, so nothing it would
   * move now is left out.
   */
  takeWorkAreaMoves() {
    this._waProven();
    const out = this._waMovedSaid.slice().sort((a, b) => a.at - b.at);
    this._waMovedSaid.length = 0;
    return out;
  }

  /** Where the proof places each area now: Map(area id -> page), or null
   *  with no proof (no sizes hook). A renumber reads it BEFORE it changes a
   *  number: a record left on an out-of-date page is the area of the sheet
   *  it is shown on (work-areas.js restampSheetLabels). */
  workAreasPlaced() {
    const proof = this.workAreaProofNow();
    if (!proof) return null;
    const out = new Map();
    for (const [id, v] of proof) if (v && typeof v === 'object' && Number.isInteger(v.page)) out.set(id, v.page);
    return out;
  }

  /** The ids of the areas shown (workAreasShown): a tag naming another is
   *  ordinary work to the view (work-areas.js knownTag). */
  workAreaIdsShown() { return this._waProven().ids; }

  /** The area he is in now ('' none): the canvas's answer, never a throw. */
  _areaNow() {
    try { return String(this.workAreaNow() || ''); } catch { return ''; }
  }

  reset() {
    // Another project from here on (loadFrom resets first): see changeCount.
    this._changes = (this._changes || 0) + 1;
    // the FILE's own ppf stamp, by _uid (stripRuntimeKeys writes it back
    // only while the item's ppf still equals it)
    this._filePpf = new Map();
    this.metadata = {
      project_name: '',
      internal_id_number: '',
      client_name: '',
      project_address: '',
      estimator_name: '',
      bid_date: '',
      project_type: '',
      project_status: '',
      project_description: '',
      project_notes: '',
      project_created: nowStamp(),
      project_modified: '',
      // The render resolution. The on-disk key is "dpi"; "import_dpi" is the
      // desktop app's SETTINGS key and never appears in a project file.
      dpi: DEFAULT_DPI,
      // Sheet identity, in the three shapes the desktop app actually uses.
      // page_labels is a LIST of auto-detected numbers; the other two are
      // DICTS keyed by a stringified page index. Writing either of them as a
      // list produces a file the desktop app cannot open.
      page_labels: [],
      page_labels_custom: {},
      page_names: {},
      page_scales: {},
      page_groups: {},
      cad_layers: defaultLayers(),
      cad_layer_current: '0',
      pixels_per_foot: DEFAULT_PPF,
      last_viewed_page: 0,
      revisions: [],
      // NO default for takeoff_lists, takeoff_list_active or
      // takeoff_main_label (desktop 3.08's takeoffs): the desktop writes
      // them only for a job of several takeoffs, and a default here would
      // put them into every job this app saves -- which the desktop would
      // then open as a job with takeoffs. They pass through loadFrom and
      // buildSaveMetadata untouched (js/core/takeoff-lists.js reads them).
    };
    this.measurements = {};       // pageKey -> item[]
    this.annotations = {};        // pageKey -> annot[]
    this.pageCount = 0;

    this._undo = [];
    this._redo = [];
    // the work areas the proof has placed in this job (_waSettle), and
    // those it moved that are still to be said (takeWorkAreaMoves)
    this._waFrozen = new Map();
    this._waMovedSaid = [];
    // every sheet the proof wrote in this job, in order, and how many of
    // them each picture of the job (snapshot()) already holds (_waCatchUp)
    this._waMoveLog = [];
    this._waSnapGen = new WeakMap();
    this._dirty = false;
    this._txDepth = 0;
    this._txSnapshot = null;
    // Set at load when the file names revision sets whose images could not be
    // read. A save must not silently drop them — see loadFrom.
    this.revisionsUnreadable = false;
    this.filePath = '';           // display name of the opened file
    this.fileHandle = null;       // FileSystemFileHandle, when we have one
    this._isolation = null;       // transient "show only these" — never saved
    // Every new set of sheets comes through here -- an open and a draft
    // restore (loadFrom), and close, New and a PDF import (newProject) -- so
    // this is where whatever was held for the LAST job is put down (the
    // count being placed: ToolController._dropPerProject). The store is
    // still empty when it fires inside loadFrom: a listener must not read it.
    this.emit('reset');
  }

  // ── loading ──────────────────────────────────────────────────────────

  /**
   * Adopt an opened project file.
   *
   * `revisionCounts` is how many sheets each revision set in the file's
   * TKREVS01 tail holds, read out of the tail's INDEX. The desktop app pairs
   * each `metadata.revisions` record with a set of decoded images; this app
   * never holds those pixels — on the largest real job they run to 1.42 GB —
   * so it pairs each record with a page COUNT instead, and fetches one page
   * only when it is drawn.
   */
  loadFrom({ metadata, annotations, measurements, pageCount, revisionCounts = [] }) {
    this.reset();
    this.pageCount = pageCount;
    // Everything the writer folds in is stripped back out here, so metadata
    // stays the project's own fields and nothing else.
    const meta = { ...metadata };
    delete meta.annotations;
    delete meta.measurements;
    delete meta._rev_images;
    this.metadata = {
      ...this.metadata,
      ...meta,
      page_labels: Array.isArray(meta.page_labels) ? meta.page_labels.slice() : [],
      page_labels_custom: indexDict(meta.page_labels_custom),
      page_names: indexDict(meta.page_names),
      page_scales: normaliseScales(meta.page_scales),
      cad_layers: Array.isArray(meta.cad_layers) && meta.cad_layers.length
        ? meta.cad_layers : defaultLayers(),
      revisions: adoptRevisions(meta.revisions, revisionCounts),
    };
    // The file SAYS it has revision sets but the tail could not be read.
    //
    // `readRevisionIndex` answers [] for a truncated or corrupt tail, by
    // design — a bad tail must never cost the main project. But that leaves
    // the records with no pixels behind them, and a save composed from what
    // is in hand would then write those records with no TKREVS01 block at
    // all: up to 1.42 GB of drawings gone, in place, with nothing said.
    //
    // Recorded here and refused at the point of saving, where it can still be
    // stopped. Google Drive has truncated this estimator's files three times.
    this.revisionsUnreadable =
      (Array.isArray(meta.revisions) ? meta.revisions.length : 0) > 0
      && revisionCounts.length === 0;
    this.measurements = normaliseStore(measurements);
    this.annotations = normaliseStore(annotations);
    this._backfillItems();
    this._dirty = false;
    this.emit('loaded');
  }

  /**
   * Repair what a desktop-written file does not carry, and RECOVER the scale
   * each item was actually drawn at.
   *
   * This is the most important thing this class does, and it is not obvious.
   *
   * The desktop app keeps ONE scale for the whole project. An estimator
   * calibrates a sheet, draws, calibrates again for a detail, draws more — and
   * every item's stored `value` was computed at whatever the scale was AT THAT
   * MOMENT. Nothing records which. Measured against the live library, 11 of 76
   * checked items disagree with what the project's current scale would give:
   * one 1,381 sq ft area re-derives as 378 sq ft, a 73% error, straight into a
   * bid.
   *
   * So the ppf is not guessed from the page. It is recovered from the item
   * itself: the geometry is in pixels and the value is in feet, so their ratio
   * IS the scale that item was drawn at, exactly. Only where that cannot be
   * inverted — a count, a pin, a zero value — are the scale words the item
   * recorded read instead, and only with none that this app can read does
   * the page's scale stand in.
   *
   * `value` is never recomputed here. What the estimator measured is what the
   * file says, and this app's job is to keep it that way.
   */
  _backfillItems() {
    for (const [key, list] of Object.entries(this.measurements)) {
      const pagePpf = this.pagePpf(Number(key));
      for (const it of list) {
        if (!it._uid) it._uid = newId('m');
        if (it.visible === undefined) it.visible = true;
        // The desktop's own stamp, written back as it came (RUNTIME_KEYS)
        // (a stamp that is a scale: a zero, a word or an endless figure is
        // recovered over, as before, and is not written back)
        if (isPpf(it.ppf)) this._filePpf.set(it._uid, Number(it.ppf));
        if (!isPpf(it.ppf)) {
          // Then the scale words the shape recorded when it was drawn, and
          // only then the sheet (desktop _framing_ppf: stamp, words, sheet).
          // The sheet's scale may have been changed since this shape was
          // drawn, and a sheet change must not re-measure it: a crossed
          // outline (value 0) cannot be inverted, but its '1/4"' still says
          // what it was drawn at. Only a figure that is a scale counts: a 0
          // from '0.0 px/ft' is no answer (desktop `if v:`), and taking it
          // would mark the shape recovered and draw it at DEFAULT_PPF.
          const found = recoverPpf(it) ?? ppfOfScaleLabel(it.scale, this.dpi);
          const recovered = Number.isFinite(found) && found > 0 ? found : null;
          it.ppf = recovered ?? pagePpf;
          it.ppf_recovered = recovered != null;
          if (!it.scale) it.scale_label = scaleLabelFor(it.ppf, this.dpi);
        }
      }
    }
    for (const list of Object.values(this.annotations)) {
      for (const a of list) if (!a._uid) a._uid = newId('a');
    }
  }

  /** Items whose scale had to be inferred rather than recovered. */
  itemsWithAssumedScale() {
    const out = [];
    for (const [key, it] of this.allItems()) {
      if (it.ppf_recovered === false && MEASURED_TYPES.has(it.type)) out.push([key, it]);
    }
    return out;
  }

  get dpi() {
    // "dpi" is the key in the file. Accept the settings spelling as a fallback
    // so a project this app wrote before the shapes were pinned still opens.
    const d = Number(this.metadata.dpi ?? this.metadata.import_dpi);
    return Number.isFinite(d) && d > 0 ? d : DEFAULT_DPI;
  }

  set dpi(v) { this.metadata.dpi = v; }

  // ── the metadata block a save writes ────────────────────────────────

  buildSaveMetadata({ baselineVisibility = null } = {}) {
    const meas = baselineVisibility || this.measurements;
    const meta = { ...this.metadata };
    meta.project_modified = nowStamp();
    // Runtime keys never reach the file. See the note on identity above.
    meta.annotations = stripRuntimeKeys(this.annotations);
    meta.measurements = stripRuntimeKeys(meas, this._filePpf);
    // A revision record carries a page count this app derived from the file's
    // own tail, and possibly a placeholder for a set of blobs the metadata
    // never described. Neither belongs on disk. Written back untouched
    // otherwise, so a save still reproduces the file it opened.
    meta.revisions = revisionsForSave(this.metadata.revisions);
    return meta;
  }

  // ── page scale ──────────────────────────────────────────────────────
  //
  // TWO SCALES, and the difference is the one thing to get right here.
  //
  // The desktop app keeps ONE scale for the whole project, in
  // metadata.pixels_per_foot. That is the field this app must read and must
  // keep writing, or a project edited here opens on the desktop measuring
  // everything at the wrong scale.
  //
  // But a real drawing set is not drawn at one scale. Details are 1/2", plans
  // are 1/4", site plans are 1"=20'. So this build ALSO keeps page_scales,
  // { pageKey: ppf }, as an additive key the desktop app does not read and
  // therefore cannot be broken by. A sheet with no entry falls back to the
  // document scale, which is exactly what the desktop app would have used.
  //
  // What makes this safe in both directions is that the stored `value` on
  // every item is authoritative and is never recomputed on load. A project
  // round-tripping through the desktop app keeps its numbers even where that
  // app has no idea a sheet had its own scale.

  get documentPpf() {
    const v = Number(this.metadata.pixels_per_foot);
    return Number.isFinite(v) && v > 0 ? v : DEFAULT_PPF;
  }

  set documentPpf(ppf) {
    this.metadata.pixels_per_foot = ppf;
  }

  pagePpf(pageKey) {
    const scales = this.metadata.page_scales || {};
    const v = Number(scales[String(pageKey)]);
    if (Number.isFinite(v) && v > 0) return v;
    return this.documentPpf;
  }

  pageScaleLabel(pageKey) {
    return scaleLabelFor(this.pagePpf(pageKey), this.dpi);
  }

  /**
   * Restate one sheet's scale: the scale box, a custom scale and a
   * calibration all come here.
   *
   * Only what is drawn NEXT is measured at it. Every item already drawn keeps
   * its own value, ppf and scale label -- his rule for both programs
   * (2026-11-30), and the desktop's: _on_scale_changed and _finish_calibration
   * change only the scale for new drawing, and _recalc_value re-measures a
   * dragged shape at the shape's own stamp (here: recompute -> itemPpf). One
   * undo step, through transact and so through markDirty.
   */
  setPageScale(pageKey, ppf) {
    this.transact('Set sheet scale', () => {
      this.metadata.page_scales = { ...(this.metadata.page_scales || {}) };
      this.metadata.page_scales[String(pageKey)] = ppf;
      // Keep the document scale following the sheet the user is working on.
      // The desktop app has only this one field, so leaving it behind would
      // make everything drawn there afterwards come out at the old scale.
      this.metadata.pixels_per_foot = ppf;
    });
    this.emit('scale-changed', { pageKey, ppf });
  }

  // ── item access ─────────────────────────────────────────────────────

  itemsOn(pageKey) {
    return this.measurements[pageKey] || (this.measurements[pageKey] = []);
  }

  annotationsOn(pageKey) {
    return this.annotations[pageKey] || (this.annotations[pageKey] = []);
  }

  /** Every item in the job, as [pageKey, item] pairs, in page order. */
  *allItems() {
    for (const key of Object.keys(this.measurements).sort(comparePageKeys)) {
      for (const it of this.measurements[key]) yield [Number(key), it];
    }
  }

  /** Items that count toward the estimate: no rulers, notes or child shapes. */
  *takeoffItems() {
    for (const [key, it] of this.allItems()) {
      if (NON_TAKEOFF_TYPES.has(it.type)) continue;
      if (it.group_child) continue;
      yield [key, it];
    }
  }

  findItem(id) {
    for (const [key, it] of this.allItems()) if (it._uid === id) return { pageKey: key, item: it };
    return null;
  }

  /**
   * Add a markup annotation to a page.
   *
   * Annotations are NOT takeoff: no quantity, no unit, no scale stamp, and no
   * place in any report. They carry only what the desktop writes.
   */
  addAnnotation(pageKey, annot, { label = 'Markup' } = {}) {
    let created = null;
    this.transact(label, () => {
      created = { visible: true, ...annot, _uid: newId('a') };
      // ...filed in the work area he is in, on its sheet (desktop
      // _add_annotation; a callout pin or an overlay picture never carries
      // one: setWorkArea pops it). Written, never kept from the dict.
      setWorkArea(created, newWorkAreaFor(this.metadata, this.pageCount, this._areaNow(),
        pageKey, STANDALONE_PAGE, this.workAreasShown()));
      this.annotationsOn(pageKey).push(created);
    });
    this.emit('annotations-changed', { pageKey });
    return created;
  }

  /** Remove annotations by runtime id. */
  removeAnnotations(ids, { label = 'Erase' } = {}) {
    const set = new Set(ids);
    if (!set.size) return 0;
    let n = 0;
    this.transact(label, () => {
      for (const key of Object.keys(this.annotations)) {
        const before = this.annotations[key].length;
        this.annotations[key] = this.annotations[key].filter(a => !set.has(a._uid));
        n += before - this.annotations[key].length;
      }
    });
    this.emit('annotations-changed', {});
    return n;
  }

  /** Add an item to a page, stamping the fields every reader relies on. */
  addItem(pageKey, item, { label = 'Add item' } = {}) {
    let created = null;
    this.transact(label, () => {
      const list = this.itemsOn(pageKey);
      const ppf = isPpf(item.ppf) ? Number(item.ppf) : this.pagePpf(pageKey);
      created = {
        _uid: newId('m'),
        visible: true,
        sort_order: this._nextSortOrder(),
        ppf,
        scale_label: scaleLabelFor(ppf, this.dpi),
        ...item,
      };
      // A caller that passed ppf keeps it; one that did not gets the page's.
      created.ppf = ppf;
      // New work is filed in the takeoff the web is in -- Main, which is no
      // tag at all (desktop _add_measurement stamping the active takeoff). A
      // dict copied from another takeoff's item does not carry it in.
      setTakeoffList(created, WEB_TAKEOFF);
      // ...and in the work area he is in (desktop _add_measurement /
      // add_standalone): set on its sheet or on no sheet, popped otherwise
      // and on a callout pin -- set-or-pop, so a dict copied from an area's
      // item does not carry its tag into another view (heal rules 2-6).
      setWorkArea(created, newWorkAreaFor(this.metadata, this.pageCount, this._areaNow(),
        pageKey, STANDALONE_PAGE, this.workAreasShown()));
      created._uid = created._uid || newId('m');
      list.push(created);
    });
    this.emit('items-changed', { pageKey });
    return created;
  }

  /**
   * The shape that carries an item's materials and framing: a run's main
   * shape (desktop _group_master), else the item itself. A run carries none
   * of them (desktop _MAIN_ONLY_KEYS): the desktop opens the Materials
   * manager from the item's row, which is its main shape.
   */
  mainShapeOf(item) {
    if (!item || !item.group_child || !item.group_id) return item;
    return groupMaster(this.measurements, item.group_id) || item;
  }

  /**
   * The framed items (desktop framing engine) among the shapes `ids`, read
   * BEFORE a change to them: what framedSay() speaks of after it.
   */
  framedProbe(ids) {
    const out = [];
    for (const id of ids || []) {
      const f = this.findItem(id);
      if (!f) continue;
      const m = this.mainShapeOf(f.item);
      if (isFramed(m)) out.push({ gid: m.group_id || null, uid: m._uid });
    }
    return out;
  }

  /**
   * After a change to framed items' shapes (framedProbe): what this app did
   * NOT do to them, in plain words -- their lumber and hardware were worked
   * out by the desktop, and follow the shapes only there. '' when none of
   * them is left, or none was framed.
   */
  framedSay(probe) {
    const said = [];
    const seen = new Set();
    for (const { gid, uid } of probe || []) {
      const key = gid || uid;
      if (seen.has(key)) continue;
      seen.add(key);
      let m = null;
      let n = 0;
      if (gid) {
        m = groupMaster(this.measurements, gid);
        n = groupSize(this.measurements, gid);
      } else {
        const f = this.findItem(uid);
        m = f ? f.item : null;
        n = m ? 1 : 0;
      }
      const w = m && n ? framedChangeWords(m) : '';
      if (w && !said.includes(w)) said.push(w);
    }
    return said.join(' ');
  }

  /**
   * The Materials manager's OK, as ONE undo step (desktop
   * AssociatedItemsManagerDialog.accept): the lines, and the two decisions
   * kept beside them. A key given as undefined is taken OFF the item, as
   * the desktop pops it: framing_suppressed with nothing left to remember,
   * framing_line_adds with no extra left.
   */
  setMaterials(id, { associated_items, framing_suppressed, framing_line_adds },
    { label = 'Materials' } = {}) {
    const found = this.findItem(id);
    if (!found) return null;
    const it = found.item;
    this.transact(label, () => {
      it.associated_items = associated_items;
      for (const [k, v] of [['framing_suppressed', framing_suppressed],
        ['framing_line_adds', framing_line_adds]]) {
        if (v === undefined) delete it[k];
        else it[k] = v;
      }
    });
    this.emit('items-changed', { pageKey: found.pageKey });
    return it;
  }

  updateItem(id, patch, { label = 'Edit item' } = {}) {
    const found = this.findItem(id);
    if (!found) return null;
    this.transact(label, () => Object.assign(found.item, patch));
    this.emit('items-changed', { pageKey: found.pageKey });
    return found.item;
  }

  /**
   * Delete WHOLE ITEMS: every shape of each one, on every sheet (desktop
   * GLPageWidget.delete_item). The Items list's Delete. One undo level.
   *
   * Every sheet, not the sheet the item was found on. This used to gather
   * the items' group_ids page by page, so deleting a multi-sheet item from
   * the list left its runs on the other sheets: drawn, listed nowhere,
   * counted nowhere -- and saved. The desktop's open-time heal
   * (one_main_shape) then gave that group its first run as its main shape,
   * and the item he deleted was back in the bid.
   *
   * A Group container going away takes its membership off the items filed
   * under it, as the desktop does, so no item points at a group that is gone.
   * Here that happens inside the undo level; the desktop does it before its
   * snapshot, so its Undo brings the container back with nothing in it.
   */
  removeItems(ids, { label = 'Delete' } = {}) {
    const set = new Set(ids);
    if (!set.size) return 0;
    const gids = new Set();
    const containers = new Set();
    let found = 0;
    for (const [, it] of this.allItems()) {
      if (!set.has(it._uid)) continue;
      found += 1;
      if (it.group_id) gids.add(it.group_id);
      if (it.type === 'group' && it.group_item_id) containers.add(String(it.group_item_id));
    }
    // Nothing of it is here any more: no undo level for a delete of nothing.
    if (!found) return 0;
    const doomed = it => set.has(it._uid) || (!!it.group_id && gids.has(it.group_id));
    const gone = [];
    this.transact(label, () => {
      for (const key of Object.keys(this.measurements)) {
        const list = this.measurements[key];
        if (containers.size) {
          for (const it of list) {
            if (containers.has(String(it.in_group || ''))) delete it.in_group;
          }
        }
        for (const it of list) if (doomed(it)) gone.push(it._uid);
        this.measurements[key] = list.filter(it => !doomed(it));
      }
    });
    this._isolationLoses(gone);
    this.emit('items-changed', {});
    return gone.length;
  }

  /**
   * Delete these SHAPES and keep each item whole (desktop delete_shapes ->
   * _drop_shape). The canvas's Delete: the Delete key, Edit > Delete
   * Selected, and Delete in the menu a long-press opens on the drawing. One
   * undo level, whatever the count.
   *
   * A run going re-adds its item from the shapes that are left. The main
   * shape going hands the item -- its name, materials and classification --
   * to the first run that remains, which re-adds the rest. Runs go first, so
   * when the main shape goes too the item passes ONCE. Returns how many went.
   */
  dropShapes(ids, { label = 'Delete' } = {}) {
    const set = new Set(ids);
    const doomed = [];
    for (const [pg, it] of this.allItems()) if (set.has(it._uid)) doomed.push([pg, it]);
    if (!doomed.length) return 0;
    // sort is stable: the runs in their page order, then the main shapes
    doomed.sort((a, b) => (!a[1].group_child) - (!b[1].group_child));
    const heirs = new Map();
    this.transact(label, () => {
      for (const [pg, it] of doomed) {
        const heir = dropShape(this, pg, it);
        if (heir) heirs.set(it._uid, heir._uid);
      }
    });
    this._isolationLoses(doomed.map(([, it]) => it._uid), heirs);
    this.emit('items-changed', {});
    return doomed.length;
  }

  /**
   * Isolation is a set of ids, so deleted shapes leave it; a main shape's
   * heir takes its place there. Emptied, it ends -- the desktop leaves
   * isolation when the item being looked at is deleted.
   */
  _isolationLoses(uids, heirs = new Map()) {
    if (!this._isolation) return;
    let changed = false;
    for (const u of uids) {
      if (!this._isolation.delete(u)) continue;
      changed = true;
      if (heirs.has(u)) this._isolation.add(heirs.get(u));
    }
    if (!changed) return;
    if (!this._isolation.size) this._isolation = null;
    this.emit('visibility-changed', {});
  }

  _nextSortOrder() {
    let max = 0;
    for (const [, it] of this.allItems()) max = Math.max(max, it.sort_order || 0);
    return max + 100;
  }

  // ── visibility and isolation ────────────────────────────────────────
  //
  // Isolation ("show only these") is a way of LOOKING, never a property of the
  // work. It must never reach the file: a save taken while isolated would
  // otherwise persist every other item as hidden, and the estimator would
  // reopen the job to a sheet that looks empty.

  /** Hide everything except these item ids, without touching stored state. */
  isolate(ids) {
    this._isolation = ids && ids.length ? new Set(ids) : null;
    this.emit('visibility-changed', {});
  }

  clearIsolation() {
    this._isolation = null;
    this.emit('visibility-changed', {});
  }

  /**
   * Every Undo and Redo ends isolation, as the desktop's _restore_state does
   * ("isolation is a view, so it simply ends here"). The set names shapes,
   * and the step just restored can give those ids other roles: Undo of the
   * drawing's Delete of an isolated main shape brought the main shape back
   * while the set held its heir -- by then a run again -- so the item came
   * back with its main shape hidden and one run showing on its own.
   */
  _endIsolation() {
    if (this._isolation) this.clearIsolation();
  }

  get isolating() { return !!this._isolation; }

  /** What the canvas should draw right now. */
  isVisible(item) {
    if (this._isolation) return this._isolation.has(item._uid);
    return item.visible !== false;
  }

  /** The stores as they must be written — real visibility, never isolation. */
  measurementsWithBaselineVisibility() {
    return this.measurements;   // isolation was never written into the items
  }

  setVisible(ids, visible) {
    const set = new Set(ids);
    this.transact(visible ? 'Show items' : 'Hide items', () => {
      for (const [, it] of this.allItems()) if (set.has(it._uid)) it.visible = !!visible;
    });
    this.emit('visibility-changed', {});
  }

  // ── page structure ──────────────────────────────────────────────────

  /**
   * The sheet number as the app shows it: a user override first, then what
   * was detected off the drawing, then a plain page number.
   * This is the one place that order lives.
   */
  pageLabel(index) {
    const custom = this.metadata.page_labels_custom?.[String(index)];
    if (custom) return String(custom);
    const detected = this.metadata.page_labels?.[index];
    if (detected) return String(detected);
    return `Pag: ${index + 1}`;
  }

  /** The detected label alone, with no override applied. */
  detectedLabel(index) {
    return String(this.metadata.page_labels?.[index] || '');
  }

  /** The user's title for the sheet. */
  pageName(index) {
    return String(this.metadata.page_names?.[String(index)] || '');
  }

  /**
   * Rename a sheet. A label equal to what was detected clears the override
   * rather than storing a duplicate, so "reset to what the drawing says" is
   * just typing it back.
   */
  setPageLabel(index, label) {
    // where each area is shown, read before the number changes
    const placed = this.workAreasPlaced();
    this.transact('Rename sheet', () => {
      const was = { [String(index)]: sheetLabelRaw(this.metadata, index) };
      const custom = { ...(this.metadata.page_labels_custom || {}) };
      const text = String(label || '').trim();
      if (!text || text === this.detectedLabel(index)) delete custom[String(index)];
      else custom[String(index)] = text;
      this.metadata.page_labels_custom = custom;
      // A work area on this sheet that was in step with its old number takes
      // the new one, in this same step (one Undo takes both back): left with
      // the old number, the desktop's open-time proof could not match an
      // area with no work to its sheet (js/core/work-areas.js). "On this
      // sheet": where it is shown (a stale record's own page may be another).
      restampSheetLabels(this.metadata, was, placed);
    });
    this.emit('pages-changed', {});
  }

  /**
   * Review Sheet Numbers' Apply: `rows[i]` = [typed number, typed title] for
   * sheet i, every sheet. Only a number that differs from the detected one
   * (and from the "Pag: n" stand-in) is stored as an override, so re-typing
   * what the drawing says clears it. One undo step, the work areas' numbers
   * (restampSheetLabels) in it.
   */
  applySheetNumbers(rows) {
    const placed = this.workAreasPlaced();
    this.transact('Rename sheets', () => {
      const was = {};
      for (let i = 0; i < this.pageCount; i++) was[String(i)] = sheetLabelRaw(this.metadata, i);
      const custom = {}, names = {};
      rows.forEach(([lab, nm], i) => {
        const label = String(lab || '').trim();
        const name = String(nm || '').trim();
        if (label && label !== this.detectedLabel(i)
            && label !== `Pag: ${i + 1}`) custom[String(i)] = label;
        if (name) names[String(i)] = name;
      });
      this.metadata.page_labels_custom = custom;
      this.metadata.page_names = names;
      restampSheetLabels(this.metadata, was, placed);
    });
  }

  setPageName(index, name) {
    this.transact('Rename sheet', () => {
      const names = { ...(this.metadata.page_names || {}) };
      const text = String(name || '').trim();
      if (!text) delete names[String(index)];
      else names[String(index)] = text;
      this.metadata.page_names = names;
    });
    this.emit('pages-changed', {});
  }

  /**
   * Record that pages were inserted at `at`. Everything filed under a later
   * page number moves along with it; the standalone bucket does not move.
   *
   * A callout pin stores `ref_page`, the index of the sheet it points at —
   * a reference INTO the set, which the bucket shuffling does not touch.
   * remapPageIndices moves it with its sheet, and a pin whose target is
   * deleted keeps its place and points nowhere (-1), as on the desktop.
   */
  notePagesInserted(at, count) {
    const atEnd = at >= this.pageCount;
    this._shiftStores(at - 1, count);
    spliceArray(this.metadata.page_labels, at, count, '');
    // Every index-keyed dict has to move with the pages, or a sheet inserted
    // in the middle silently takes the name and scale of the one after it.
    for (const key of INDEX_DICT_KEYS) {
      this.metadata[key] = shiftIndexDict(this.metadata[key], at - 1, count);
    }
    // ...and every record the revision model files by sheet, and every index
    // stored INSIDE a record: a callout's target, an overlay's compared
    // sheet, a group's pages, the sheet a revision ADDED (sheet_origin).
    remapPageIndices(this.metadata, this.measurements, insertMapper(at, count),
      { reordered: !atEnd });
    this.pageCount += count;
    this.clearHistory('a sheet was added');
    this.markDirty();
    // `at` and `delta` are carried so anything keyed by page index OUTSIDE
    // this class can move with the sheets too — temporary dimensions are.
    this.emit('pages-changed', { at, delta: count });
  }

  /**
   * Record that one page was removed. Its items go with it.
   *
   * `sizes` = {page: [w, h]} the TRUE pixel sizes (the PNG's own,
   * js/core/work-areas.js workAreaDeleteSizes) of the sheets the work
   * areas' judge needs, read before the delete; `size` = this sheet's alone.
   * A size not handed in is unknown. The judge (sheetDeleteJudge, the
   * desktop proof's steps on the job as it is before the delete): a desktop
   * work area goes with this sheet only when the proof places it here; this
   * sheet's record proven on another sheet moves there; one not proven is
   * kept for the desktop to place. The tags of an area that went come off the
   * work it left elsewhere (an item on no sheet), as the desktop's
   * save-time heal takes them off.
   */
  notePageRemoved(index, { size = null, sizes = null } = {}) {
    const last = index >= this.pageCount - 1;
    let judge = null;
    if (Array.isArray(this.metadata.work_areas) && this.metadata.work_areas.length) {
      const known = { ...(sizes || {}) };
      if (Array.isArray(size) && size.length >= 2) known[String(index)] = size;
      // before anything moves: the numbers, the work and the sizes of now
      judge = sheetDeleteJudge(this.metadata, this.measurements, this.annotations,
        this.pageCount, index, known);
    }
    // A multi-shape item whose MASTER is on this sheet lives on through its
    // runs on other sheets: one of them takes the item over first, exactly
    // as the desktop does (_promote_masters_leaving). Without it the runs
    // were left with no master, every reader skips a run, and the rest of
    // the item silently left the bid -- here and in the desktop on reopen.
    promoteMastersLeaving(this.measurements, index);
    delete this.measurements[index];
    delete this.annotations[index];
    this._shiftStores(index, -1);
    (this.metadata.page_labels || []).splice(index, 1);
    for (const key of INDEX_DICT_KEYS) {
      const d = { ...(this.metadata[key] || {}) };
      delete d[String(index)];
      this.metadata[key] = shiftIndexDict(d, index, -1);
    }
    const { droppedWorkAreas } = remapPageIndices(this.metadata, this.measurements,
      deleteMapper(index), {
        reordered: !last,
        workAreaJudge: judge,
      });
    if (droppedWorkAreas.length) {
      const live = new Set(areaRecords(this.metadata).map(r => r.area_id));
      const gone = droppedWorkAreas.map(r => workAreaOf({ work_area: r.area_id }))
        .filter(a => a && !live.has(a));
      dropWorkAreaTags([this.measurements, this.annotations], gone);
    }
    this.pageCount = Math.max(0, this.pageCount - 1);
    // What is left of each multi-shape item is added up again: a run that
    // went with the sheet is no longer in its item's total (_resync_groups).
    resyncGroups(this, { layout: true });
    this.clearHistory('a sheet was deleted');
    this.markDirty();
    this.emit('pages-changed', { at: index, delta: -1 });
  }

  /**
   * Drop the undo history.
   *
   * A snapshot holds the metadata and the two page-keyed stores, but NOT the
   * PageStore that owns the sheet images — that lives outside this class and
   * cannot be cloned, since its pages are slices of a 2 GB file. So an undo
   * taken across a sheet insert or delete would restore item buckets keyed for
   * a page list that no longer exists, and items would reappear on the wrong
   * drawings.
   *
   * Clearing is the honest answer. The alternative is an undo that looks like
   * it worked and quietly moved somebody's takeoff to another sheet.
   */
  clearHistory(reason = '') {
    if (!this._undo.length && !this._redo.length) return;
    this._undo.length = 0;
    this._redo.length = 0;
    this.emit('history-changed', { cleared: true, reason });
  }

  _shiftStores(after, delta) {
    for (const store of [this.measurements, this.annotations]) {
      const moved = {};
      for (const key of Object.keys(store)) {
        moved[shiftPageKey(Number(key), after, delta)] = store[key];
      }
      for (const key of Object.keys(store)) delete store[key];
      Object.assign(store, moved);
    }
  }

  // ── undo / redo ─────────────────────────────────────────────────────

  // Both directions copy, so neither the live job nor the snapshot can ever
  // hold an object or an array the other one holds: an edit after a snapshot
  // never reaches into it, and an undo never hands back an object the redo
  // stack still keeps. Only the strings are shared -- see copySharingStrings.
  snapshot() {
    const snap = {
      measurements: copySharingStrings(this.measurements),
      annotations: copySharingStrings(this.annotations),
      metadata: copySharingStrings(this.metadata),
      pageCount: this.pageCount,
    };
    // the work-area sheets the open-time proof has written so far
    this._waSnapGen.set(snap, this._waMoveLog.length);
    return snap;
  }

  restore(snap) {
    // a picture from before the proof wrote an area's sheet: that sheet
    this._waCatchUp(snap);
    const before = this.measurements;
    this.measurements = copySharingStrings(snap.measurements);
    this.annotations = copySharingStrings(snap.annotations);
    this.metadata = copySharingStrings(snap.metadata);
    this.pageCount = snap.pageCount;
    // Every item object was just replaced by a copy -- an undo, a redo, a
    // long press putting a trembled shape back. Anything holding an item
    // finds it again in the store put back (by _uid), and `before` says
    // which ones this restore took off (ToolController._rearmCount: the
    // count being placed). Said before the callers' 'items-changed'.
    this.emit('restored', { before });
  }

  /**
   * Run `fn` as one undoable step.
   *
   * Nesting is allowed and collapses: an outer transaction owns the snapshot,
   * so a compound edit built from smaller ones lands on the undo stack once.
   */
  transact(label, fn) {
    if (this._txDepth === 0) {
      this._txSnapshot = this.snapshot();
      this._txArea = this._areaNow();
    }
    this._txDepth += 1;
    try {
      return fn();
    } finally {
      this._txDepth -= 1;
      if (this._txDepth === 0) {
        // The level remembers the work area it was made in (desktop
        // _note_made_in): an undo of it from elsewhere goes there.
        this._undo.push({ label, state: this._txSnapshot, area: this._txArea });
        if (this._undo.length > UNDO_DEPTH) this._undo.shift();
        this._redo.length = 0;
        this._txSnapshot = null;
        this.markDirty();
        this.emit('history-changed', {});
      }
    }
  }

  /**
   * Push a step whose "before" state was captured earlier — a drag, where the
   * snapshot has to be taken on pointerdown but is only worth keeping if the
   * pointer actually moved something.
   *
   * Goes through the same depth cap as transact(). Pushing straight onto
   * _undo bypassed it, and a long editing session grew the stack without
   * bound, every entry a full clone of the project.
   */
  pushUndo(label, state, { area } = {}) {
    // a picture from before the proof wrote an area's sheet: that sheet
    this._waCatchUp(state);
    // made where he is now, unless the caller took the picture elsewhere
    this._undo.push({ label, state, area: area === undefined ? this._areaNow() : String(area || '') });
    if (this._undo.length > UNDO_DEPTH) this._undo.shift();
    this._redo.length = 0;
    this.markDirty();
    this.emit('history-changed', {});
  }

  get canUndo() { return this._undo.length > 0; }
  get canRedo() { return this._redo.length > 0; }
  get undoLabel() { return this._undo[this._undo.length - 1]?.label || ''; }
  get redoLabel() { return this._redo[this._redo.length - 1]?.label || ''; }

  /** The scales an undo or a redo can move: every sheet's, and the one the
   *  next shape is drawn at. Compared before and after a step, so the scale
   *  box and its readout are told when a step put a scale back. */
  _scalesNow() {
    return JSON.stringify([this.metadata.page_scales || {}, this.metadata.pixels_per_foot ?? null]);
  }

  undo() {
    const step = this._undo.pop();
    if (!step) return false;
    const back = { label: step.label, state: this.snapshot(), booking: step.booking,
      area: step.area };
    const touched = this._areasTouchedBy(step);
    this._redo.push(back);
    const scales = this._scalesNow();
    this._restoreKeepingBook(step, 'undo');
    // A rename's moves of the tool and the list go back with its names --
    // before 'items-changed' below rebuilds the list (_fireTool).
    this._fireTool(step, back, 'undo');
    this._endIsolation();
    this.markDirty();
    this.emit('history-changed', {});
    this.emit('items-changed', {});
    this.emit('pages-changed', {});
    // A step that set a scale (the scale box, a custom scale, a
    // calibration) puts it back too: the scale box and its readout follow,
    // or they keep showing the scale the sheet no longer has -- and picking
    // that scale again would fire no change, so it could not be asked for.
    if (this._scalesNow() !== scales) this.emit('scale-changed', { undo: true });
    this.emit('undo-area', { direction: 'undo', touched, madeIn: step.area ?? null });
    return true;
  }

  redo() {
    const step = this._redo.pop();
    if (!step) return false;
    const back = { label: step.label, state: this.snapshot(), booking: step.booking,
      area: step.area };
    const touched = this._areasTouchedBy(step);
    this._undo.push(back);
    const scales = this._scalesNow();
    this._restoreKeepingBook(step, 'redo');
    this._fireTool(step, back, 'redo');
    this._endIsolation();
    this.markDirty();
    this.emit('history-changed', {});
    this.emit('items-changed', {});
    this.emit('pages-changed', {});
    if (this._scalesNow() !== scales) this.emit('scale-changed', { redo: true });
    this.emit('undo-area', { direction: 'redo', touched, madeIn: step.area ?? null });
    return true;
  }

  /**
   * The work areas whose work an undo or redo of `step` changes (desktop
   * _areas_touched): read BEFORE its picture is put back. null when the job
   * has no work areas and he is in none -- nothing is followed then (and no
   * store is scanned). Said after the step as 'undo-area' {direction,
   * touched, madeIn}: the app follows it into (or out of) its area.
   */
  _areasTouchedBy(step) {
    try {
      const recs = this.metadata.work_areas;
      if (!this._areaNow() && !(Array.isArray(recs) && areaRecords(this.metadata).length)) return null;
      return areasTouched(this.measurements, this.annotations,
        step.state.measurements, step.state.annotations);
    } catch {
      return null;
    }
  }

  // ── which drawing counts, across an undo ────────────────────────────
  //
  // A snapshot here holds the whole metadata, and the book
  // (metadata.sheet_version) is in it. Restored wholesale, an undo of ANY
  // older edit would put back the book as it stood then — taking back a
  // "Count this version" he clicked since, a number moving with nothing on
  // screen asking for it. The desktop keeps the book out of the history for
  // exactly that reason, and so does this: every undo and redo carries the
  // book as it stands.
  //
  // The one exception is a booking a TAKEOFF caused — the first takeoff on
  // an empty sheet, or his Yes to counting the drawing his takeoff just
  // landed on. That exists because of the takeoff, so it rides the takeoff's
  // undo level (`step.booking`): Ctrl+Z takes it back, Ctrl+Y makes it
  // again — but only while it is still that booking, never one he changed
  // since (desktop _undo_booking). Whatever moved is SAID: the 'booking'
  // event carries what the totals were counted under before.

  /** The book as it stands, and each revision's booked_over, to carry. */
  _bookNow() {
    return {
      book: this.metadata.sheet_version ? structuredClone(this.metadata.sheet_version) : null,
      over: new Map((this.metadata.revisions || [])
        .map(r => [String(r.id), r.booked_over ? structuredClone(r.booked_over) : null])),
    };
  }

  _restoreKeepingBook(step, direction) {
    const kept = this._bookNow();
    // The job as it stood BEFORE this step: what the step's sentence is
    // measured from. Read after the restore, the totals were already the
    // picture's, and Ctrl+Z of a Yes named only what came back.
    const prior = { metadata: this.metadata, measurements: this.measurements,
      pageCount: this.pageCount };
    this.restore(step.state);
    if (kept.book && Object.keys(kept.book).length) this.metadata.sheet_version = kept.book;
    else delete this.metadata.sheet_version;
    for (const r of this.metadata.revisions || []) {
      const o = kept.over.get(String(r.id));
      if (o) r.booked_over = o;
      else if (kept.over.has(String(r.id))) delete r.booked_over;
    }
    const tag = step.booking;
    if (!tag) return;
    const page = tag.page;
    const [frm, to] = direction === 'undo' ? [tag.now, tag.was] : [tag.was, tag.now];
    const book = { ...(this.metadata.sheet_version || {}) };
    if (String(book[String(page)] || '') !== frm) return;
    // The takeoff on the sheet must be exactly what it was on that side of
    // the takeoff: anything he did in between is his, and wins.
    const fp = takeoffFingerprint(this.measurements[page] || []);
    if (tag.kind === 'asked') {
      const want = direction === 'undo' ? tag.fpBefore : tag.fpAfter;
      if (JSON.stringify(sortedObj(fp)) !== JSON.stringify(sortedObj(want || {}))) return;
    } else {
      const rids = Object.keys(fp);
      const ok = direction === 'undo' ? rids.length === 0
        : (rids.length === 1 && rids[0] === to);
      if (!ok) return;
    }
    const before = this.metadata.sheet_version ? { ...this.metadata.sheet_version } : null;
    if (to) book[String(page)] = to;
    else delete book[String(page)];
    if (Object.keys(book).length) this.metadata.sheet_version = book;
    else delete this.metadata.sheet_version;
    this.emit('booking', { page, direction, kind: tag.kind || 'first', to, bookBefore: before,
      prior });
  }

  // ── what a rename moved in the tool and the list, across an undo ────
  //
  // A rename (js/core/classify.js renameClassification) rewrites names in
  // the store -- the snapshot takes those back -- and moves what the TOOL
  // and the LIST hold that named the old one: the next item's floor, an
  // armed count's answers, the list's filters and folded headings. None of
  // that is in the snapshot, so the rename's level carries it (`step.tool`,
  // the desktop's class_tool tag). An undo or redo says 'class-tool'
  // {tag, direction, applied} once the store is back and before anything
  // rebuilds the list: each holder (the controller, the Items list) puts
  // back its own moves -- only those still holding what the step left
  // there -- and adds them to `applied`. The level that reverses this one
  // carries exactly those, so Redo moves them forward again.

  /**
   * Hang a rename's tool moves on the newest undo level -- the rename's own
   * -- when that level is still `level`. False when the history has moved
   * past it.
   */
  tagTool(level, tag) {
    if (!level || this._undo[this._undo.length - 1] !== level) return false;
    level.tool = tag;
    return true;
  }

  _fireTool(step, back, direction) {
    const tag = step.tool;
    if (!tag) return;
    const applied = new Set();
    this.emit('class-tool', { tag, direction, applied });
    const moves = (tag.moves || []).filter(mv => applied.has(mv));
    if (!moves.length && !tag.rename) return;
    back.tool = { ...tag, moves };
  }

  /**
   * Hang a booking on the newest undo level — the takeoff that caused it —
   * when that level is still `level`. False when the history has moved past
   * it: the booking is then his own, like a click on Count this version.
   */
  tagBooking(level, tag) {
    if (!level || this._undo[this._undo.length - 1] !== level) return false;
    level.booking = tag;
    return true;
  }

  /** The newest undo level, to hand back to tagBooking. */
  get undoTop() { return this._undo[this._undo.length - 1] || null; }

  // ── dirty state ─────────────────────────────────────────────────────

  get dirty() { return this._dirty; }

  /**
   * A count that moves on with EVERY edit — not only the first one, as the
   * dirty flag does — and with every project loaded or reset; it never goes
   * back. Taken at one moment and compared at a later one, it says whether
   * anything was done in between, which the dirty flag cannot once it is
   * set: a save that took a while (the share sheet reading the file) may
   * mark the project saved only if nothing was done while it ran, and a file
   * that arrives minutes after it was picked may replace the project only if
   * nothing was done while it came (js/core/save-route.js).
   */
  get changeCount() { return this._changes || 0; }

  markDirty() {
    this._changes = (this._changes || 0) + 1;
    if (!this._dirty) {
      this._dirty = true;
      this.emit('dirty-changed', { dirty: true });
    }
  }

  markSaved() {
    this._dirty = false;
    this.emit('dirty-changed', { dirty: false });
  }

  emit(type, detail = {}) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}

// ── helpers ───────────────────────────────────────────────────────────────

function nowStamp() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  let h = d.getHours();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd}/${d.getFullYear()} ${String(h).padStart(2, '0')}:${mi} ${ampm}`;
}

function defaultLayers() {
  return [
    { name: '0', color: '#ffffff', visible: true, locked: false },
  ];
}

/**
 * A deep copy of the JSON-shaped stores that SHARES ITS STRINGS, and only
 * its strings.
 *
 * Undo kept each level as a structuredClone, and structuredClone copies
 * strings too. The annotations carry the desktop's CAD pictures as base64 --
 * since 3.06 an overlay picture is kept at up to 6000 px, tens of MB in ONE
 * string -- so every edit copied every picture in the job again: 10 levels of
 * one 24 MB picture added 264 MB of heap, and UNDO_DEPTH is 60. On an iPad
 * that is a tab that runs out of memory and takes the unsaved work with it.
 *
 * A string cannot be changed in place, so one copy of it can sit in any
 * number of snapshots and in the live job at once and none of them can tell.
 * Everything else is copied: every object and every array is new, so nothing
 * mutable is ever shared between a snapshot and the live state. Numbers,
 * booleans, null and undefined have no identity to share.
 *
 * The stores are JSON in all but name -- every save writes them with
 * JSON.stringify -- so there are no cycles. Anything that is not a plain
 * object or array (a Map, a typed array) goes to structuredClone, as all of it
 * used to, and a function throws there exactly as it always did.
 */
export function copySharingStrings(v) {
  if (v === null) return v;
  const t = typeof v;
  if (t === 'function' || t === 'symbol') return structuredClone(v);
  if (t !== 'object') return v;                 // string, number, boolean, ...
  if (Array.isArray(v)) {
    const out = new Array(v.length);
    for (let i = 0; i < v.length; i++) out[i] = copySharingStrings(v[i]);
    return out;
  }
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) return structuredClone(v);
  const out = {};
  for (const k of Object.keys(v)) {
    const c = copySharingStrings(v[k]);
    // A file may name a key "__proto__"; assigning it would set the
    // prototype instead of keeping the key.
    if (k === '__proto__') {
      Object.defineProperty(out, k, { value: c, enumerable: true, writable: true, configurable: true });
    } else {
      out[k] = c;
    }
  }
  return out;
}

function normaliseStore(store) {
  const out = {};
  for (const [k, v] of Object.entries(intKeyed(store))) {
    out[k] = Array.isArray(v) ? v : [];
  }
  return out;
}

/**
 * Older files carried one scale for the whole document. Spread it across the
 * sheets rather than losing it — a document-wide scale is still what every
 * sheet in that file was measured at.
 */
function normaliseScales(pageScales) {
  const out = {};
  for (const [k, v] of Object.entries(pageScales || {})) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) out[String(k)] = n;
  }
  return out;
}

/**
 * Pair each saved revision record with the sheet count of its image set.
 *
 * The file stores the two separately and pairs them BY POSITION: the nth
 * `metadata.revisions` record describes the nth set of blobs in the TKREVS01
 * tail. Verified across the library — every project's blob counts match its
 * records' `page_labels` lengths exactly, set for set.
 *
 * A record whose images are not in this file gets `pageCount: 0`. It is kept
 * rather than dropped: the id is still real, every item ever taken off that
 * revision is stamped with it, and minting a fresh id on a re-import would
 * strand them for good. It simply has no pages to show.
 *
 * A set of blobs with no record is the other way round — it has pages and no
 * description. It is given a placeholder so the sheets can still be looked at,
 * flagged `_orphanSet` so the save strips it back out and the file keeps
 * exactly the `revisions` array it arrived with.
 */
function adoptRevisions(saved, counts) {
  const list = Array.isArray(saved) ? saved : [];
  const out = [];
  for (let i = 0; i < Math.max(list.length, counts.length); i++) {
    const rec = list[i];
    const n = Number.isFinite(counts[i]) ? counts[i] : 0;
    if (rec) {
      out.push({
        ...rec,
        // Which set of blobs in the tail is this record's. It is just `i` —
        // the file pairs them by position and nothing else — but everything
        // downstream reads a FILTERED list (visible, non-empty), where the
        // array position no longer means the set number. Carrying it avoids
        // every bug of the form "column 3 fetched revision 4's pixels".
        _setIndex: i,
        id: String(rec.id || ''),
        match: revIndexMap(rec.match),
        extra: revSlotMap(rec.extra),
        page_labels: Array.isArray(rec.page_labels) ? rec.page_labels.slice() : [],
        visible: rec.visible !== false,
        archived: !!rec.archived,
        pageCount: n,
      });
    } else {
      out.push({
        _setIndex: i,
        id: `rev-unnamed-${i}`, date: '', description: `Revision ${i + 1}`,
        notes: '', source: '', added: '', visible: true, archived: false,
        page_labels: [], match: {}, extra: {}, pageCount: n, _orphanSet: true,
      });
    }
  }
  return out;
}

/** A revision's match map: {mainPageIndex: revPageIndex}, both real indices. */
function revIndexMap(m) {
  const out = {};
  for (const [k, v] of Object.entries(m || {})) {
    const i = parseInt(k, 10);
    const j = Number(v);
    if (Number.isFinite(i) && Number.isInteger(j) && j >= 0) out[String(i)] = j;
  }
  return out;
}

/** A revision's extra map: {slotId: revPageIndex}. The key is NOT an index. */
function revSlotMap(m) {
  const out = {};
  for (const [k, v] of Object.entries(m || {})) {
    const j = Number(v);
    if (k && Number.isInteger(j) && j >= 0) out[String(k)] = j;
  }
  return out;
}

/**
 * Revision fields this app adds at runtime and the file must never carry.
 *
 * `pageCount` is read back from the tail on every open, and `_orphanSet`
 * describes a record that does not exist on disk at all. Writing either would
 * change a file the round-trip test proves byte-identical.
 */
const REVISION_RUNTIME_KEYS = ['pageCount', '_orphanSet', '_setIndex'];

/** The `revisions` array as the file wants it: no runtime keys, no orphans. */
function revisionsForSave(revs) {
  return (revs || []).filter(r => !r._orphanSet).map(r => {
    const copy = { ...r };
    for (const key of REVISION_RUNTIME_KEYS) delete copy[key];
    return copy;
  });
}

/**
 * The metadata dicts keyed by a stringified page index.
 *
 * NOT page_groups: the desktop's page_groups is a LIST of {id, name,
 * pages: [...]}, and shifting it as a dict turned that list into an object
 * the desktop then iterates as strings. remapPageIndices moves it, the
 * desktop's way.
 */
const INDEX_DICT_KEYS = ['page_labels_custom', 'page_names', 'page_scales'];

/** {revId: pieces of takeoff} on one sheet — what an undo must find again. */
export function takeoffFingerprint(items) {
  const out = {};
  for (const m of items || []) {
    if (!isTakeoffType(m)) continue;
    const r = itemRevId(m);
    out[r] = (out[r] || 0) + 1;
  }
  return out;
}

function sortedObj(o) {
  return Object.fromEntries(Object.entries(o || {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

// ── multi-shape items across a page delete (desktop GLPageWidget) ────────

// The desktop's _PROMOTE_KEYS since its floor rounds: framing_excluded
// (the lines he chose 'Do not include' for), framing_line_adds (the extras
// on top of a line) and framing_applied (an applied, frozen list) go to the
// heir too -- dropped, the next desktop recompute brought the left-out
// lines back, lost the extras, and re-framed an applied list on top of its
// frozen lines (every line bought twice).
// Before them, since 3.08, in_group included (the Group
// container the item is filed under: a run added with Add Shape is born
// without it, so a main shape's heir fell out of its Group) -- and, as
// there, an in_group the doomed main shape does NOT have is popped off the
// heir (promoteChild, set-or-pop). The two programs write the same store,
// and tests/revision-counting.mjs compares the heirs: change it in both or
// in neither. Desktop 3.11 hands the work area on too (set or popped, like
// the takeoff, D:44420-44422); so does promoteChild now, held to the
// desktop's own _promote_child by tests/work-areas-keep.mjs.
const PROMOTE_KEYS = ['name', 'label', 'notes', 'floor_level', 'category', 'layer',
  'sub_category', 'cost_type', 'sort_order', 'associated_items', 'color', 'visible',
  'pitch', 'purpose', 'catalog_code', 'catalog_unit', 'framing', 'framing_suppressed',
  'in_group', 'framing_excluded', 'framing_line_adds', 'framing_applied'];

/** desktop _promote_child: a run takes over the item from its master. */
function promoteChild(doomed, heir) {
  for (const k of PROMOTE_KEYS) if (k in doomed) heir[k] = doomed[k];
  // The item's TAKEOFF goes with the item -- set or popped, never through
  // the loop above: `if k in doomed` cannot hand on Main, which is no key at
  // all, so a run carrying a stray tag kept it and half the item changed
  // takeoff. An empty `doomed` (resyncGroups giving a group with no main
  // shape its first) hands on nothing: the shape keeps its own tag.
  if (doomed && typeof doomed === 'object' && Object.keys(doomed).length) {
    setTakeoffList(heir, takeoffListOf(doomed));
    // ...and its work area (desktop 3.11), the same way: set or popped.
    setWorkArea(heir, workAreaOf(doomed));
    // ...and so does its Group, "in no Group" included, for the same reason
    // (desktop 3.08's round 3 fixes, R3RF-2): the loop hands a Group on but
    // never its absence, so a run a 3.07 (or kept-aside) put-back left filed
    // in a Group he had taken the item out of put the item back in it --
    // one of ANOTHER takeoff, if the item had moved since.
    if (!('in_group' in doomed)) delete heir.in_group;
  }
  delete heir.group_child;
  // new_master.get("value", 0): a value that is there is taken as it is
  heir.own_value = 'value' in heir ? heir.value : 0;
  if ('perimeter' in heir) heir.own_perimeter = heir.perimeter;
  if ('flat_area' in heir) heir.own_flat = heir.flat_area;
  if ('total_ft' in heir) heir.own_total_ft = heir.total_ft;
}

function pageKeysSorted(meas) {
  return Object.keys(meas).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
}

/** desktop _promote_masters_leaving: before `page` is dropped. */
export function promoteMastersLeaving(meas, page) {
  for (const m of [...(meas[page] || [])]) {
    const gid = m.group_id;
    if (!gid || m.group_child) continue;
    const heirs = [];
    for (const pg of pageKeysSorted(meas)) {
      if (pg === page) continue;
      for (const s of meas[pg] || []) {
        if (s.group_id === gid && s.group_child) heirs.push(s);
      }
    }
    if (heirs.length) {
      // its pieces stay with its room, which is going (desktop round 5)
      pinFloorRoomEdits(m, m);
      promoteChild(m, heirs[0]);
    }
  }
}

/**
 * Every multi-shape master re-adds its shapes — only the runs on drawings
 * their sheets count from, as the desktop's _sync_group does.
 *
 * `layout: true` is the desktop's _resync_groups, after a page came or went:
 * a group left with no master also promotes its first shape, and a lone
 * master's own numbers become its numbers. `layout: false` is its
 * _resync_group_totals, after the book moved: the masters' totals only.
 */
export function resyncGroups(project, { layout = false } = {}) {
  const meas = project.measurements;
  const seen = new Set();
  const all = [];
  for (const pg of pageKeysSorted(meas)) for (const m of meas[pg] || []) all.push([pg, m]);
  if (layout) {
    for (const [, m] of all) {
      const gid = m.group_id;
      if (gid && m.group_child && !seen.has(gid)) {
        seen.add(gid);
        if (!all.some(([, x]) => x.group_id === gid && !x.group_child)) promoteChild({}, m);
      }
    }
  }
  const counts = runCounter(project);
  for (const [pg, m] of all) {
    if (m.group_child) continue;
    if (!m.group_id && !('own_value' in m)) continue;
    if (!m.group_id) {
      if (!layout) continue;
      for (const [k, own] of [['value', 'own_value'], ['perimeter', 'own_perimeter'],
        ['flat_area', 'own_flat'], ['total_ft', 'own_total_ft']]) {
        if (own in m) m[k] = m[own];
      }
      m.group_count = 1;
      continue;
    }
    syncMaster(all, counts, pg, m);
  }
}

/**
 * Which runs are ADDED UP is the counting rule's (desktop _shape_counts ->
 * run_counts_towards): a run on a drawing its sheet does not count from is
 * drawn and numbered, and is in no total.
 */
function runCounter(project) {
  const model = new CountingModel({ metadata: project.metadata,
    measurements: project.measurements, pageCount: project.pageCount });
  return (p, x) => model.runCountsTowards(p, x);
}

/** desktop _sync_group: the master `m` on page `pg` re-adds its shapes. */
function syncMaster(all, counts, pg, m) {
  const get = (o, k, dflt) => (k in o ? o[k] : dflt);
  const shapes = all.filter(([, x]) => x.group_id === m.group_id)
    .sort((a, b) => (!!a[1].group_child - !!b[1].group_child) || (a[0] - b[0]));
  const children = shapes.filter(([, x]) => x.group_child);
  const adding = children.filter(([p, x]) => counts(p, x)).map(([, x]) => x);
  const mine = counts(pg, m);
  // own + sum(c.get(key, 0) or 0 for c in adding): Python's sum(), which
  // carries the bits a running `+` drops (pySum)
  const sum = (key, ownKey) => {
    const own = mine ? (Number(get(m, ownKey, get(m, key, 0)) || 0) || 0) : 0;
    return own + pySum(adding.map(c => Number(get(c, key, 0) || 0) || 0));
  };
  m.value = sum('value', 'own_value');
  m.group_count = 1 + children.length;
  m.shape_no = 1;
  children.forEach(([, c], i) => { c.shape_no = i + 2; c.group_count = m.group_count; });
  if (m.type === 'area' || m.type === 'slope_area') m.perimeter = sum('perimeter', 'own_perimeter');
  if (m.type === 'slope_area') m.flat_area = sum('flat_area', 'own_flat');
  if (m.type === 'linear_count') m.total_ft = sum('total_ft', 'own_total_ft');
}

/** Every [page, item] in the store, pages ascending, each page in its order. */
function storeOrder(meas) {
  const all = [];
  for (const pg of pageKeysSorted(meas)) for (const m of meas[pg] || []) all.push([pg, m]);
  return all;
}

/** desktop _sync_group for ONE master: only its item is added up again. */
function syncGroup(project, master) {
  if (!master || !master.group_id) return;
  const all = storeOrder(project.measurements);
  const at = all.find(([, x]) => x === master);
  if (!at) return;
  syncMaster(all, runCounter(project), at[0], master);
}

/** desktop _group_master: the shape of group `gid` that is not a run. */
function groupMaster(meas, gid) {
  for (const [, m] of storeOrder(meas)) {
    if (m.group_id === gid && !m.group_child) return m;
  }
  return null;
}

/**
 * desktop _drop_shape: take ONE shape off `page` and keep its item whole.
 * A run going re-adds its main shape from what is left; a main shape going
 * hands the item to the first run that remains (master first, then by page:
 * _measurement_group), which then re-adds the rest. No undo level and no
 * event -- the caller (Project.dropShapes) owns both. Returns the heir.
 *
 * Only that one item is added up again, as on the desktop: an unrelated
 * item's total is never rewritten by a delete it had no part in.
 */
function dropShape(project, page, doomed) {
  const list = project.measurements[page] || [];
  // The MAIN shape of a floor drawn as several going: the pieces that name
  // no room are its own, so they stay with it and do not land on the shape
  // that carries the item next (desktop _drop_shape, round 5). Only the
  // main shape, and only while the item has more than this one shape.
  const gid0 = doomed.group_id;
  if (gid0 && !doomed.group_child && groupSize(project.measurements, gid0) > 1) {
    pinFloorRoomEdits(doomed, doomed);
  }
  const i = list.indexOf(doomed);
  if (i >= 0) list.splice(i, 1);
  const gid = doomed.group_id;
  if (!gid) return null;
  if (doomed.group_child) {
    syncGroup(project, groupMaster(project.measurements, gid));
    return null;
  }
  const model = new CountingModel({ metadata: project.metadata,
    measurements: project.measurements, pageCount: project.pageCount });
  const runs = model.measurementGroup(gid).filter(([, s]) => s.group_child);
  if (!runs.length) return null;
  const heir = runs[0][1];
  promoteChild(doomed, heir);
  syncGroup(project, heir);
  return heir;
}

/** How many shapes carry `gid` on any page (desktop len(_measurement_group)). */
function groupSize(meas, gid) {
  let n = 0;
  for (const list of Object.values(meas)) {
    for (const s of list || []) if (s && s.group_id === gid) n += 1;
  }
  return n;
}

/** Anything keyed by page index, normalised to a dict of string keys. */
function indexDict(v) {
  const out = {};
  if (Array.isArray(v)) {
    // A list written by an older build of THIS app. Carry the values over
    // rather than dropping the user's sheet names on the floor.
    v.forEach((val, i) => { if (val) out[String(i)] = val; });
    return out;
  }
  for (const [k, val] of Object.entries(v || {})) {
    if (val !== '' && val != null) out[String(k)] = val;
  }
  return out;
}

/** Move an index-keyed dict along when pages are inserted or removed. */
function shiftIndexDict(dict, after, delta) {
  const out = {};
  for (const [k, v] of Object.entries(dict || {})) {
    const n = Number(k);
    if (!Number.isFinite(n)) { out[k] = v; continue; }
    out[String(shiftPageKey(n, after, delta))] = v;
  }
  return out;
}

function spliceArray(arr, at, count, fill) {
  if (!Array.isArray(arr)) return;
  arr.splice(at, 0, ...new Array(count).fill(fill));
}

// ── scale recovery ────────────────────────────────────────────────────────

/** Types whose stored value is a real-world measurement, so scale matters. */
const MEASURED_TYPES = new Set([
  'area', 'slope_area', 'grid', 'tile', 'distance', 'polyline', 'linear_count',
  // The one type whose scale is deliberately NOT the sheet's. When its own
  // cannot be recovered there is nothing left to fall back on that is even
  // approximately right, so it belongs here before any other type does.
  'ref_distance',
]);

// A recovered ppf outside this band is arithmetic noise from a degenerate
// shape, not a drawing scale. Fall back rather than trust it.
const PPF_MIN = 0.5;
const PPF_MAX = 1500;

/**
 * The pixels-per-foot an item was drawn at, inverted from its own geometry and
 * its stored value. Returns null when the item carries nothing to invert.
 */
export function recoverPpf(item) {
  const pts = item.points || [];
  // A multi-shape master's `value` is the total over EVERY shape, while its
  // points are only its own. Dividing one shape's pixels by three shapes' feet
  // recovers a scale wrong by roughly the shape count — and it lands inside
  // the guard band, so it is accepted as recovered rather than flagged.
  const own = shapeOwn(item);
  const value = own.value;
  if (!(value > 0)) return null;

  let ppf = null;
  switch (item.type) {
    case 'area':
    case 'grid':
    case 'tile': {
      if (pts.length < 3) return null;
      const px2 = polygonArea(pts);
      if (!(px2 > 0)) return null;
      ppf = Math.sqrt(px2 / value);
      break;
    }
    case 'slope_area': {
      // The value is the SLOPED area; the flat one is what the pixels measure.
      const flat = own.flat;
      if (pts.length < 3 || !(flat > 0)) return null;
      const px2 = polygonArea(pts);
      if (!(px2 > 0)) return null;
      ppf = Math.sqrt(px2 / flat);
      break;
    }
    case 'distance':
    case 'polyline':
    // The reference distance inverts exactly like a plain one — two points
    // in pixels, one length in feet — and it is the ONE type that cannot
    // fall back to the page when the inversion is missing, because the whole
    // object exists to say it was not measured at the page's scale.
    case 'ref_distance': {
      if (pts.length < 2) return null;
      const px = pathLength(pts);
      if (!(px > 0)) return null;
      ppf = px / value;
      break;
    }
    case 'linear_count': {
      // A count cannot be inverted, but the run it was counted along can.
      const ft = own.totalFt;
      if (pts.length < 2 || !(ft > 0)) return null;
      const px = pathLength(pts);
      if (!(px > 0)) return null;
      ppf = px / ft;
      break;
    }
    default:
      return null;
  }

  if (!Number.isFinite(ppf) || ppf < PPF_MIN || ppf > PPF_MAX) return null;
  return ppf;
}
