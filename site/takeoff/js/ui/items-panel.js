// items-panel.js — the PROJECT ITEMS tree.
//
// THE TREE IS DERIVED, NEVER STORED. Every rebuild walks the flat measurement
// store and nests items by three string fields on each item: floor_level,
// category, sub_category. Ordering inside every level is by sort_order, and a
// group's position is the MINIMUM sort_order of the items under it.
//
// Introducing a persisted tree here would be a bug, not a feature: an older
// .takeoff file has no such structure, and two sources of truth for where an
// item sits is exactly how items go missing from an estimate.

import {
  valueString, notesWithPurpose, displayName, itemUnit,
} from '../core/measure.js';
import { GROUP_HUES, mix, itemColor, hex } from '../render/theme.js';
import { unitTotals, moneyShows, pyStrCmp } from './report-html.js';
import { reportQty } from '../core/measure.js';
import { STANDALONE_PAGE } from '../core/takeoff-file.js';
import {
  CountingModel, sheetRows, sheetTitle, sheetTip, sheetNotes, sheetValueStr, sheetPageWords,
  countsHere, notCountedHereWhy, soloCount, nWords,
} from '../core/counting.js';
import { headerAct, headerTip, rowsUnder, HDR_FIELD, HDR_WHAT, SOLO } from '../core/classify.js';
import {
  classNameProblem, classificationPlan, existingSpelling, classLists, renameWhat, renameNotes,
  mergeQuestion, renameSaid, followRename, renameClassification, isClassRow, unfiledItems,
  sheetsOfGroups, assignWhat, assignOptions, assignSaid, assignClassification, applyClassTool,
  pyTitle, pyCapitalize, classStrip, rowsNow, planCounts,
} from '../core/classify.js';
import { holdGesture } from './hold.js';
import {
  inTakeoffList, WEB_TAKEOFF, hasOtherTakeoffs, takeoffListLabel, takeoffsSaid,
} from '../core/takeoff-lists.js';
import { pyFixed } from '../core/pyformat.js';
import { isApplied, isLaborCost } from '../core/framing-lines.js';
import { footMoney, poolPlanOf, filterPasses, workAreaReport } from './reports.js';
import {
  areaRowText, areaComboRgb, areaChipRgb, areaChipTip, emptyAreaWords, workAreaOf, areaReportName,
} from '../core/work-areas.js';

/** Item types the panel never lists — rulers, markup and Group containers. */
const EXCLUDED = new Set(['distance', 'textnote', 'page_ref', 'pitch', 'ref_distance', 'group']);

export const FLOOR_LEVEL_PRESETS = [
  '', 'Level 1', 'Level 2', 'Level 3', 'Level 4',
  'Roof', 'Basement', 'Foundation', 'Mezzanine', 'Penthouse',
];
export const CATEGORY_PRESETS = [
  '', 'Framing', 'Concrete', 'Masonry', 'Structural Steel',
  'Wood Framing', 'MEP', 'Electrical', 'Plumbing', 'HVAC',
  'Roofing', 'Drywall', 'Flooring', 'Doors & Windows',
  'Insulation', 'Site Work', 'Miscellaneous',
];

/** Said once a session, the first time the list is on screen with something
 *  in it in the touch layout: an iPad never shows a tooltip. */
export const HOLD_HINT = 'Hold a heading or a row for its menu';

/** The section of the items on no sheet, while the list shows one sheet
 *  (desktop _SOLO): its fold key, its heading, its hue. */
export const SOLO_KEY = `fl\x00${SOLO}`;
export const SOLO_LABEL = 'Not on a sheet';
export const SOLO_HUE = '#8c8c8c';

/** The per-browser setting the chip is kept in -- the desktop's own key. */
export const SHEET_SETTING = 'items_panel_sheet_only';

/** How long a page turn or a drawing flip waits before the list follows
 *  (desktop _sheet_timer): Newest lands on a sheet and then on its newest
 *  drawing, two changes, and the list rebuilds once. */
export const SHEET_FOLLOW_MS = 80;

/** The drawing a list on one sheet was built for: page, revision, its page. */
export function sheetKeyOf(view) {
  return view ? `${view.page}|${view.revId || ''}|${view.revPage ?? ''}` : null;
}

export class ItemsPanel extends EventTarget {
  constructor({ root, listEl, floorFilterEl, groupFilterEl, costToggleEl, footEl, project, host,
    sheetChipEl = null, titleEl = null, areaBarEl = null, areaPickEl = null, areaMoreEl = null,
    areaSwatchEl = null }) {
    super();
    this.root = root;
    this.listEl = listEl;
    this.floorFilterEl = floorFilterEl;
    this.groupFilterEl = groupFilterEl;
    this.costToggleEl = costToggleEl;
    this.footEl = footEl;
    this.sheetChipEl = sheetChipEl;
    this.titleEl = titleEl;
    // The AREA row (desktop 3.11's, D:55430): the work area he is in, and
    // the takeoff's others to go into -- a view, asked of the host.
    this.areaBarEl = areaBarEl;
    this.areaPickEl = areaPickEl;
    this.areaMoreEl = areaMoreEl;
    this.areaSwatchEl = areaSwatchEl;
    /** The AREA row's rows by area id (what each row's chip says), and
     *  whether the chooser is being filled (its change is no pick then). */
    this._waInfo = new Map();
    this._waRepop = false;
    /** The floor and group filters that fell back to All in a rebuild since
     *  this was last asked (desktop _filters_fell): going into an area says
     *  them -- in silence the list reads as items gone. */
    this._filtersFell = [];
    this.project = project;
    this.host = host || {};

    this.costFilter = 'all';
    this.floorFilter = null;
    this.groupFilter = null;
    /** Collapse state lives on the panel and is never persisted. */
    this.collapsed = new Set();
    this.selected = new Set();
    this._repop = false;
    /** The tree the last refresh listed (floor -> category -> sub ->
     *  [[page, item]]): what Collapse all folds, and the rows under a
     *  heading. View state, like `collapsed`. */
    this._tree = new Map();
    /** How many rows the last refresh listed, and whether the one-time hold
     *  hint has been said -- for this page's life, never saved. */
    this._listed = 0;
    this._hinted = false;
    /** Every item the last build listed (desktop _listed_ids): what the
     *  rename form counts as hidden by the filters is the rest. */
    this._listedIds = new Set();
    /** Which job this is: one more every time another comes in. A form
     *  asked about one job and answered in the next is no answer. */
    this._job = 0;
    /** The menu this list opened (the host's handle) and where the list
     *  stood then: a menu points at a row, so the list scrolling under it
     *  closes it. */
    this._menu = null;
    this._menuTop = 0;
    /** The SHEET chip (desktop 3.06): only what is drawn on the drawing on
     *  screen. A per-browser setting (SHEET_SETTING), off unless he turned
     *  it on, never written to a .takeoff. What the last build of one
     *  sheet's list found -- view state like `collapsed`:
     *    _here         Map {item: [its shapes painted here]}
     *    _sheetPages   Map {group_id: Set of its sheets}
     *    _sheetShapes  Map {group_id: how many shapes it has}
     *    _sheetView    the drawing it was built for {page, revId, revPage},
     *                  while its rows are the ones on screen
     *    _sheetKey     the same as a key (sheetKeyOf), null for no build
     *    _opening      the list says 'Opening …' (a drawing on its way)
     *    _soloCount    the items on no sheet then (NOT ON A SHEET opens on
     *                  one more). */
    this.sheetChip = false;
    this._here = new Map();
    this._sheetPages = new Map();
    this._sheetShapes = new Map();
    this._sheetView = null;
    this._sheetKey = null;
    this._opening = false;
    this._soloCount = null;
    this._sheetTimer = 0;
    /** How many times the list's rows were built: a page turn is one. */
    this.builds = 0;
    // Remembered from the last time, as the desktop's set_settings: a start
    // with it on folds the items on no sheet, as turning it on does.
    let on = false;
    try { on = !!this.host.settings?.get?.(SHEET_SETTING); } catch { on = false; }
    if (on) { this.collapsed.add(SOLO_KEY); this._soloCount = null; }
    this.sheetChip = on;
    this._syncChip();

    this._bind();
  }

  // ── one sheet: the SHEET chip ───────────────────────────────────────

  /** The drawing on screen, from the host, or null when there is no sheet
   *  for the list to be on: {page, revId, revPage, coming} -- `coming`
   *  while a drawing of it is still on its way (a turn, the newest drawing
   *  after it, a flip). */
  _view() {
    const v = this.host.view?.();
    if (!v || !Number.isInteger(v.page) || v.page < 0 || v.page >= (this.project.pageCount || 0)) return null;
    return v;
  }

  /** Is the list showing one sheet's takeoff right now? (desktop sheet_only) */
  sheetOnly() {
    return this.sheetChip && !!this._view();
  }

  /** The sheet the list is on, by its name -- '' when it is not on one --
   *  as every sentence of the chip names a sheet (the desktop's
   *  _page_final_label, CountingModel.pageLabel). */
  _sheetLabel(view) {
    if (!view) return '';
    const model = this._model || new CountingModel({ metadata: this.project.metadata,
      measurements: this.project.measurements, pageCount: this.project.pageCount });
    return model.pageLabel(view.page);
  }

  _syncChip() {
    const b = this.sheetChipEl;
    if (!b) return;
    b.classList.toggle('on', this.sheetChip);
    b.setAttribute('aria-pressed', this.sheetChip ? 'true' : 'false');
  }

  /** The chip pressed (desktop _on_sheet_chip): turned on, the items on no
   *  sheet start folded away -- the list is about the sheet now, and they
   *  are one tap from it. Remembered for the next time. */
  _onSheetChip() {
    const on = !this.sheetChip;
    if (on) {
      this.collapsed.add(SOLO_KEY);
      this._soloCount = null;
    }
    this.sheetChip = on;
    this._syncChip();
    try { this.host.settings?.set?.(SHEET_SETTING, on); } catch { /* the list still follows */ }
    this.refresh();
  }

  /**
   * The canvas turned the page or flipped the drawing (desktop
   * on_sheet_shown). With the chip off nothing runs: the full list is the
   * same on every sheet. With it on, once the changes have stopped, the
   * list is rebuilt -- only if the drawing on screen is not the one it was
   * built for, and not while a drawing is still on its way: the landing
   * says so again when it is up. A list saying 'Opening X1.2…' is rebuilt
   * the moment that drawing is up: the landing is the one decided word
   * (goToPage's), there is nothing left to wait out, and a turn onto a
   * sheet already decoded never shows the note at all.
   */
  onSheetShown() {
    if (!this.sheetChip) return;
    clearTimeout(this._sheetTimer);
    this._sheetTimer = 0;
    if (this._opening) {
      const v = this._view();
      if (v && !v.coming) { this.refresh(); return; }
    }
    this._sheetTimer = setTimeout(() => this._sheetTurned(), SHEET_FOLLOW_MS);
  }

  _sheetTurned() {
    this._sheetTimer = 0;
    if (!this.sheetChip) return;
    const v = this._view();
    if (v && v.coming) return;
    if (sheetKeyOf(v) !== this._sheetKey) this.refresh();
  }

  /** An item added with + while the list shows one sheet lands in the
   *  folded NOT ON A SHEET section: it is unfolded, so it is seen to arrive.
   *  Counted over the whole job, so a filter or a page turn never opens it
   *  (desktop _open_solo_on_add). */
  _openSoloOnAdd() {
    const n = soloCount(this.project.measurements, this._inList());
    if (this._soloCount !== null && n > this._soloCount) this.collapsed.delete(SOLO_KEY);
    this._soloCount = n;
  }

  /** The title: 'ITEMS ON X1.1' while the list is on one sheet, cut at 12
   *  and said whole in its tooltip -- and, for a finger, by a tap on it. */
  _setTitle(label) {
    const t = this.titleEl;
    if (!t) return;
    t.textContent = sheetTitle(label);
    t.title = this._titleTip(label, this._tl || null);
    t.classList.toggle('sheet', !!label);
  }

  /** The title's tooltip: the sheet's sentence, and in a job of several
   *  takeoffs, first, the takeoff the list is of (desktop refresh: "Takeoff:
   *  Deck — Only the items drawn on ..."). The title's TEXT never changes:
   *  it is the desktop's _title_for. */
  _titleTip(label, tl) {
    const tip = sheetTip(label);
    return tl ? `Takeoff: ${tl.label}${tip ? ` — ${tip}` : ''}` : tip;
  }

  _sayTitle() {
    const label = this.sheetOnly() ? this._sheetLabel(this._view()) : '';
    // ...the same words a tap says, asked of the job as it is now: in a job
    // of several takeoffs there is always something to say.
    const said = this._titleTip(label, takeoffsSaid(this.project.metadata, this.project.measurements));
    if (said) this.host.say?.(said);
  }

  /** A tap on the footer says its hover words, on one line: an iPad shows
   *  no tooltip. Nothing when it has none. */
  _sayFoot() {
    const said = String(this.footEl?.title || '').split('\n').map(s => s.trim()).filter(Boolean).join(' ');
    if (said) this.host.say?.(said);
  }

  /** A line of text in the list: what the SHEET chip leaves out. */
  _sheetNote(text, empty = false) {
    const el = document.createElement('div');
    el.className = `sheet-note${empty ? ' empty' : ''}`;
    el.textContent = text;
    return el;
  }

  /** The list's top line in a job of several takeoffs: which one it is of,
   *  and that the others are the desktop app's (a class of its own: the
   *  SHEET chip's lines are counted as .sheet-note). */
  _takeoffNote(tl) {
    const el = document.createElement('div');
    el.className = 'takeoff-note';
    el.textContent = `Takeoff: ${tl.label}. This job also has ${tl.words}, worked on in the desktop app — `
      + 'not shown or totalled here.';
    return el;
  }

  _bind() {
    this.costToggleEl?.addEventListener('click', ev => {
      const btn = ev.target.closest('button[data-cost]');
      if (!btn) return;
      this.costFilter = btn.dataset.cost;
      for (const b of this.costToggleEl.querySelectorAll('button')) {
        b.classList.toggle('on', b === btn);
      }
      this.refresh();
    });
    this.floorFilterEl?.addEventListener('change', () => {
      if (this._repop) return;
      this.floorFilter = this.floorFilterEl.value === '\x00ALL' ? null : this.floorFilterEl.value;
      this.refresh();
    });
    this.groupFilterEl?.addEventListener('change', () => {
      if (this._repop) return;
      this.groupFilter = this.groupFilterEl.value === '\x00ALL' ? null : this.groupFilterEl.value;
      this.refresh();
    });
    // A menu opened from the list points at the row or heading it was
    // opened on. When the list scrolls under it -- the held finger slid on
    // into a scroll, a wheel -- that row has moved away, and the menu goes
    // (a desktop menu holds the list still while it is open).
    this.listEl.addEventListener('scroll', () => {
      if (this._menu && Math.abs((this.listEl.scrollTop || 0) - this._menuTop) > 1) this._closeMenu();
    }, { passive: true });
    this.sheetChipEl?.addEventListener('click', () => this._onSheetChip());
    // The AREA row: a pick goes in ('' leaves), through the host, which
    // may refuse (a sheet that cannot be shown): the row is put back to the
    // truth then (desktop _on_work_area_picked). ⋯ is the area's menu.
    this.areaPickEl?.addEventListener('change', () => {
      if (this._waRepop) return;
      const aid = String(this.areaPickEl.value || '');
      if (aid !== this._workAreaScope()) this.host.pickWorkArea?.(aid);
    });
    this.areaMoreEl?.addEventListener('click', ev => {
      ev.stopPropagation();
      const aid = this._workAreaScope() || String(this.areaPickEl?.value || '');
      this._openedMenu(this.host.workAreaMenu?.(aid, ev));
    });
    this.titleEl?.addEventListener('click', () => this._sayTitle());
    // ...and the footer's: what a filter or a work area makes of its money
    // is its hover text (_updateFoot), and a finger cannot hover
    this.footEl?.addEventListener('click', () => this._sayFoot());
    // Another job (every open and every new job resets the project first):
    // the drawing the list was built for is the last job's, and so is the
    // count of items on no sheet -- an opened job added none of its own.
    this.project.addEventListener?.('reset', () => {
      this._sheetView = null;
      this._sheetKey = null;
      this._soloCount = null;
      this._job += 1;
    });
    // An undo or redo of a rename (or a Set): the filters and the folded
    // headings it moved go back -- or forward -- with the names, before the
    // list is rebuilt (js/core/classify.js applyClassTool).
    this.project.addEventListener?.('class-tool', ev => applyClassTool(ev.detail,
      mv => mv[1] === this || mv[1] === this.collapsed));
  }

  /** A menu the list has just opened: the host's handle, or nothing. */
  _openedMenu(handle) {
    this._menu = handle || null;
    this._menuTop = this.listEl.scrollTop || 0;
  }

  /** Close the menu the list opened, if it is still the one on screen. */
  _closeMenu() {
    const handle = this._menu;
    this._menu = null;
    handle?.close?.();
  }

  setSelection(ids) {
    this.selected = new Set(ids);
    const lit = this._lights(this.selected);
    for (const row of this.listEl.querySelectorAll('.row')) {
      row.classList.toggle('on', lit(row));
    }
    this._scrollToRow(this.listEl.querySelector('.row.on'));
  }

  /**
   * Which rows a selection lights (desktop _apply_selection): the row of a
   * selected shape itself, or the row of the item a selected RUN belongs to.
   * A run of a multi-sheet item is not listed -- it rolls up into its item's
   * row -- and shares its item's group_id (data-gid on the row), so a run
   * tapped on its own sheet lights the item's row, as its main shape does.
   * (A group_id of '' is no group: the desktop never writes one.)
   */
  _lights(ids) {
    const gids = new Set();
    if (ids.size) {
      for (const [, it] of this.project.allItems()) {
        if (it.group_id && ids.has(it._uid)) gids.add(String(it.group_id));
      }
    }
    return row => ids.has(row.dataset.id) || (!!row.dataset.gid && gids.has(row.dataset.gid));
  }

  /**
   * Bring a row into view by scrolling the LIST, and nothing else (as
   * scrollIntoView's block 'nearest'). scrollIntoView scrolls every
   * ancestor that can scroll, an overflow:hidden one too: on a phone, with
   * the Items drawer shut, a tap on a shape on the drawing slid the whole
   * page 315 px sideways under the finger -- the tap's click then folded a
   * heading in the drawer, and the bar's buttons stayed off screen.
   */
  _scrollToRow(row) {
    const list = this.listEl;
    if (!row || !row.getBoundingClientRect || !list.getBoundingClientRect) return;
    const L = list.getBoundingClientRect();
    const R = row.getBoundingClientRect();
    let by = 0;
    if (R.top < L.top) by = R.top - L.top;
    else if (R.bottom > L.bottom) by = Math.min(R.bottom - L.bottom, R.top - L.top);
    if (by) list.scrollTop = (list.scrollTop || 0) + by;
  }

  /**
   * What was just selected ON THE DRAWING, found in the list (desktop
   * highlight_measurement): the sections its row is folded away in -- its
   * floor, its category, its sub-category -- are opened, the list is rebuilt
   * when one was folded, and its row is lit and scrolled to. Without this, a
   * Collapse all left every shape tapped on the sheet with no row to show.
   * The item is the one selected last (the desktop's selection is one item;
   * a Ctrl+click adds its item last). For a run of a multi-sheet item the
   * sections are the run's own (they are its item's, as add-shape writes
   * them) and the row is its item's (_lights); where two rows answer, the
   * last is scrolled to, as the desktop's target is.
   *
   * Only for a selection the desktop's list is told about (main.js: the
   * controller's `reveal`) -- not a right-click, not a finger's hold.
   */
  revealSelection(ids) {
    const list = [...ids];
    const m = list.length ? this.project.findItem(list[list.length - 1])?.item : null;
    if (m) {
      const fl = classStrip(m.floor_level);
      const cat = classStrip(m.category);
      const sub = classStrip(m.sub_category);
      const keys = [`fl\x00${fl}`, `cat\x00${fl}\x00${cat}`];
      if (sub) keys.push(`sub\x00${fl}\x00${cat}\x00${sub}`);
      let opened = false;
      for (const k of keys) if (this.collapsed.delete(k)) opened = true;
      if (opened) {
        this.selected = new Set(list);
        this.refresh();
      }
    }
    this.setSelection(list);
    if (m) {
      const its = [...this.listEl.querySelectorAll('.row')].filter(this._lights(new Set([m._uid])));
      this._scrollToRow(its[its.length - 1]);
    }
  }

  // ── build ───────────────────────────────────────────────────────────

  /** m => is it in the takeoff he is in? (the canvas's own test, handed in
   *  as host.inActiveList; Main's without one). What the list shows,
   *  totals and offers is that takeoff's -- as the drawing paints it. */
  _inList() {
    return this.host.inActiveList || (m => inTakeoffList(m, WEB_TAKEOFF));
  }

  refresh() {
    const p = this.project;
    this._syncWorkAreaRow();
    const floorsAll = [];
    const catsAll = [];
    let all = [];
    // What counts, asked once per rebuild: an item traced on a drawing its
    // sheet does not count from is LISTED -- it is his work and he can find
    // it -- but marked NOT COUNTED and left out of the totals at the foot,
    // exactly as the report leaves it out.
    this._model = this.host.counting?.() || new CountingModel({
      metadata: p.metadata, measurements: p.measurements, pageCount: p.pageCount });
    this._counts = new Map();
    const inList = this._inList();
    // A job of several takeoffs: what the list says of them, asked once
    // per rebuild -- its top line, its empty state, its foot and its title
    // (null with Main alone, where every word is as before).
    this._tl = takeoffsSaid(p.metadata, p.measurements);
    const shown = [];
    for (const key of Object.keys(p.measurements)) {
      for (const m of p.measurements[key]) {
        if (EXCLUDED.has(m.type)) continue;
        if (m.group_child) continue;          // child shapes roll up into the master
        if (!inList(m)) continue;             // another takeoff's: hidden, as on the canvas
        const fl = classStrip(m.floor_level);
        const cat = classStrip(m.category);
        // Collect every existing value BEFORE filtering, so the filter combos
        // always list what is in the project even when it is filtered out.
        if (!floorsAll.includes(fl)) floorsAll.push(fl);
        if (!catsAll.includes(cat)) catsAll.push(cat);
        shown.push([Number(key), m]);
      }
    }
    // in the desktop's order (refresh: sorted(key=lambda s: (s == "", s))):
    // the blank one last, the rest by code point as Python compares text
    // -- the browser's language order put 'basement' before 'Main', where
    // the desktop and the Report Center's Floor box put it after
    const emptyLast = (a, b) => (a === '') - (b === '') || pyStrCmp(a, b);
    floorsAll.sort(emptyLast);
    catsAll.sort(emptyLast);
    // The filter boxes first: a floor or group this list no longer has
    // falls back to All HERE, before the rows are filtered -- filtered by
    // the value it fell from, going into a work area with nothing on that
    // floor listed nothing under a box reading All Floors (v37 R6b).
    this._repopulateFilters(floorsAll, catsAll);
    // The list's three filters in the reports' words, read once per rebuild
    const filtersNow = { floor: this.floorFilter, category: this.groupFilter, costType: this.costFilter };
    for (const [k, m] of shown) {
      // the reports' own test (filterPasses): the floor this list is
      // filtered to is the floor the Estimate is filtered to
      if (!filterPasses(m, filtersNow)) continue;
      all.push([k, m]);
      this._counts.set(m, this._model.itemCountsTowards(k, m));
    }
    // What this build lists, by item (desktop _listed_ids) -- the rename
    // form's 'hidden by the list's filters' is every other item it renames.
    // The desktop lists a Group container whenever the filters let it
    // through, so one counts as listed here too, though the web shows no
    // Group section: the sentence is the desktop's for the same job.
    const boxes = [];
    for (const key of Object.keys(p.measurements)) {
      for (const m of p.measurements[key]) {
        if (m.type !== 'group' || m.group_child) continue;
        if (!inList(m)) continue;             // another takeoff's Group
        if (!filterPasses(m, filtersNow)) continue;
        boxes.push(m);
      }
    }
    this._listedIds = new Set([...all.map(([, m]) => m), ...boxes]);

    this.listEl.textContent = '';
    this._tree = new Map();
    this._listed = 0;
    // One sheet (the SHEET chip): said in the title. What the list was
    // built for is remembered, so a turn that shows the same drawing again
    // rebuilds nothing.
    const view = this.sheetChip ? this._view() : null;
    const label = this._sheetLabel(view);
    this._setTitle(label);
    this._sheetKey = null;
    // The drawing the rows on screen were built for -- only while they are
    // on screen: a build of the full list (the chip off), of 'Opening …' or
    // of an empty list forgets it, so a drawing still coming is never shown
    // rows built before (the chip off and on again, a turn away and back)
    // as if they were the rows he was just looking at.
    const was = this._sheetView;
    this._sheetView = null;
    this._opening = false;
    this._here = new Map();
    this._sheetPages = new Map();
    this._sheetShapes = new Map();
    if (!all.length) {
      this.listEl.appendChild(this._emptyState());
      // Nothing listed can still have money under a floor or group filter
      // (lines filed there under items not listed: "0 items · $7"). With
      // the SHEET chip on that money is the whole job's, as on every other
      // chip-on footer, and the line says so ('Whole job, filtered:'), or
      // it reads as this sheet's.
      this._updateFoot([], !!view);
      return;
    }

    // Backfill sort_order in +100 steps for anything created without one.
    let curMax = Math.max(0, ...all.map(([, m]) => Number(m.sort_order) || 0));
    for (const [, m] of all) {
      if (m.sort_order === undefined) { curMax += 100; m.sort_order = curMax; }
    }

    // The footer keeps the whole job's totals while the list shows one
    // sheet, and says so ('Whole job:'): what is listed is a part of it.
    const whole = all;
    let notes = null;
    let solo = null;
    if (view) {
      // A drawing still on its way: a turned-to sheet still decoding, or its
      // newest drawing after it. The rows of the drawing that WILL be up are
      // not known yet -- it says so, under the new sheet's title. A drawing
      // of the sheet the list is already on (a flip, a re-read) keeps the
      // rows of the one he was looking at until it lands.
      const built = !view.coming ? view : (was && was.page === view.page ? was : null);
      if (!built) {
        if (this._tl) this.listEl.appendChild(this._takeoffNote(this._tl));
        this.listEl.appendChild(this._sheetNote(`Opening ${label}…`, true)).classList.add('opening');
        this._opening = true;
        this._updateFoot(whole, true);
        return;
      }
      const sheet = sheetRows(this._model, all, built, inList);
      this._sheetView = { page: built.page, revId: built.revId || '', revPage: built.revPage ?? null };
      this._sheetKey = sheetKeyOf(this._sheetView);
      this._here = sheet.here;
      this._sheetPages = sheet.pages;
      this._sheetShapes = sheet.shapes;
      solo = new Set(sheet.solo.map(([, m]) => m));
      all = [...sheet.rows, ...sheet.solo];
      // One sheet lists its rows, each Group one of them is in, and the
      // items on no sheet (desktop _sheet_rows).
      const inBoxes = new Set(sheet.rows.map(([, m]) => String(m.in_group || '')));
      this._listedIds = new Set([...all.map(([, m]) => m),
        ...boxes.filter(b => b.group_item_id && inBoxes.has(String(b.group_item_id)))]);
      this._openSoloOnAdd();
      notes = sheetNotes(sheet, label);
    }
    this.builds += 1;

    const tree = new Map();
    for (const [pg, m] of all) {
      const fl = solo && solo.has(m) ? SOLO : classStrip(m.floor_level);
      const cat = classStrip(m.category);
      const sub = classStrip(m.sub_category);
      if (!tree.has(fl)) tree.set(fl, new Map());
      const cats = tree.get(fl);
      if (!cats.has(cat)) cats.set(cat, new Map());
      const subs = cats.get(cat);
      if (!subs.has(sub)) subs.set(sub, []);
      subs.get(sub).push([pg, m]);
    }
    this._tree = tree;
    this._listed = all.length;
    // (with the chip on, `all` is this sheet's rows and the items on no sheet)

    const gmin = list => (list.length ? Math.min(...list.map(([, m]) => m.sort_order || 0)) : 0);
    const flatten = map => [...map.values()].flatMap(v => (v instanceof Map ? flatten(v) : v));

    let floors = [...tree.keys()].sort(
      (a, b) => gmin(flatten(tree.get(a))) - gmin(flatten(tree.get(b)))
    );
    // The items on no sheet go last whatever their numbers say: the list is
    // about the sheet.
    if (tree.has(SOLO)) floors = [...floors.filter(f => f !== SOLO), SOLO];

    const frag = document.createDocumentFragment();
    let parity = 0;
    // What the SHEET chip leaves out is said, never just missing: on top
    // when nothing is drawn here, under this sheet's rows otherwise.
    let footer = notes ? notes.footer : null;
    // ...and, first, which takeoff this is of in a job of several.
    if (this._tl) frag.appendChild(this._takeoffNote(this._tl));
    if (notes && notes.top) frag.appendChild(this._sheetNote(notes.top, true));

    floors.forEach((fl, fi) => {
      if (fl === SOLO && footer) {
        frag.appendChild(this._sheetNote(footer));
        footer = null;
      }
      const hue = fl === SOLO ? SOLO_HUE : GROUP_HUES[fi % GROUP_HUES.length];
      const cats = tree.get(fl);
      const flItems = flatten(cats);
      const flClosed = this.collapsed.has(`fl\x00${fl}`);
      // Each heading carries what it IS -- the raw floor, category and
      // sub-category its rows share, as the desktop's row meta does -- so
      // its menu and its tooltip are worked out from the same answer.
      frag.appendChild(this._groupHeader('floor', fl === SOLO ? SOLO_LABEL : (fl || 'No Floor Level'), flItems,
        flClosed, hue, null, `fl\x00${fl}`, { type: 'floor', fl, cat: null, sub: null }));
      if (flClosed) return;

      const catKeys = [...cats.keys()].sort(
        (a, b) => gmin(flatten(cats.get(a))) - gmin(flatten(cats.get(b)))
      );

      catKeys.forEach((cat, ci) => {
        const catLast = ci === catKeys.length - 1;
        const subs = cats.get(cat);
        const catItems = flatten(subs);
        const catClosed = this.collapsed.has(`cat\x00${fl}\x00${cat}`);
        frag.appendChild(this._groupHeader('cat', cat || 'Uncategorized', catItems,
          catClosed, hue, { cols: [], elbow: 0, last: catLast },
          `cat\x00${fl}\x00${cat}`, { type: 'cat', fl, cat, sub: null }));
        if (catClosed) return;

        const subKeys = [...subs.keys()].sort(
          (a, b) => gmin(subs.get(a)) - gmin(subs.get(b))
        );

        // Loose items and sub groups interleave in ONE ordered sequence, so
        // the elbow connectors land on the real last child. A loose item can
        // therefore sit between two sub-category groups.
        const entries = [];
        for (const sub of subKeys) {
          const items = subs.get(sub).slice()
            .sort((a, b) => (a[1].sort_order || 0) - (b[1].sort_order || 0));
          if (sub) entries.push(['sub', sub, items]);
          else for (const it of items) entries.push(['item', it, items]);
        }

        const catCont = !catLast;
        entries.forEach((ent, ei) => {
          const last = ei === entries.length - 1;
          if (ent[0] === 'item') {
            const [pg, m] = ent[1];
            frag.appendChild(this._itemRow(pg, m, parity, hue,
              { cols: [catCont], elbow: 1, last }));
            parity ^= 1;
          } else {
            const [, sub, subItems] = ent;
            const key = `sub\x00${fl}\x00${cat}\x00${sub}`;
            const subClosed = this.collapsed.has(key);
            frag.appendChild(this._groupHeader('sub', sub, subItems, subClosed, hue,
              { cols: [catCont], elbow: 1, last }, key, { type: 'sub', fl, cat, sub }));
            if (subClosed) return;
            const subCont = !last;
            subItems.forEach(([pg, m], ii) => {
              frag.appendChild(this._itemRow(pg, m, parity, hue,
                { cols: [catCont, subCont], elbow: 2, last: ii === subItems.length - 1 }));
              parity ^= 1;
            });
          }
        });
      });
    });

    if (footer) frag.appendChild(this._sheetNote(footer));
    this.listEl.appendChild(frag);
    this.setSelection(this.selected);
    this._updateFoot(whole, !!view);
    this.maybeHint();
  }

  /**
   * The one-time hint: an iPad shows no tooltip, so the first time the list
   * is ON SCREEN with a heading or a row in it while the layout is touch, the
   * status line says how a finger opens their menus. Once for this page's
   * life (a session) -- never saved, no setting. Asked after every rebuild,
   * and by the app whenever the list may have come on screen (a drawer
   * opened, the panel shown again, the layout switched). The host may say it
   * later (when the status line is free); if by then the layout is not touch
   * or the list is off screen, it is dropped unsaid and asked for again the
   * next time all of it is true.
   */
  maybeHint() {
    if (this._hinted || !this._hintDue()) return;
    this._hinted = true;
    this.host.hint?.(HOLD_HINT, {
      still: () => this._hintDue(),
      dropped: () => { this._hinted = false; },
    });
  }

  _hintDue() {
    return !!this._listed && !!this.host.touchLayout?.() && !!this.host.listShown?.();
  }

  // ── a heading's menu ────────────────────────────────────────────────

  /**
   * What a heading's menu offers besides Collapse all and Expand all --
   * 'rename', 'assign', 'group' or '' -- asked by the menu AND the tooltip,
   * so the tooltip cannot promise what the menu does not have (desktop
   * _header_act; tests/heading-menu.mjs holds both to it). '' until the web
   * can rename and set from a heading (the host's canClassifyFromHeadings,
   * the one switch), and '' whenever the list is read-only (a version up,
   * View Only): neither may offer a write.
   */
  _headerAct(meta) {
    if (!this.host.canClassifyFromHeadings?.() || this.host.readOnly?.()) return '';
    return headerAct(meta);
  }

  /** The heading's tooltip, from the same act as its menu (desktop
   *  _header_tip): no 'Drag to reorder', the web cannot reorder; in the
   *  touch layout the same sentence in a finger's words. */
  _headerTitle(meta) {
    return headerTip(meta, {
      canDrag: false, act: this._headerAct(meta), touch: !!this.host.touchLayout?.(),
    });
  }

  /**
   * The heading menu's entries, as the desktop's _show_header_menu builds
   * them: the act's entry and a rule when there is one, then Collapse all
   * (every section listed now folds) and Expand all (everything unfolds).
   * The tree and the rows are the ones listed when the menu opened, as the
   * desktop's meta carries them. A Set files THOSE rows, found again when
   * it is chosen by who they are, not by where the heading sits then
   * (classify.js rowsNow): the desktop's menu is modal, the web's is not --
   * an Undo while it is up puts a copy of every item in the job, and a page
   * turn with the SHEET chip on rebuilds the list for the next sheet under
   * it (a row is a snapshot: carry its identity, re-derive it on the
   * click). A menu opened in one job writes nothing in the next.
   */
  _headerEntries(meta) {
    const act = this._headerAct(meta);
    const job = this._job;
    const tree = this._tree;
    const rows = rowsUnder(tree, meta);
    const what = HDR_WHAT[HDR_FIELD[meta.type]] || '';
    const label = act === 'group' ? 'Rename group…'
      : act === 'rename' ? `Rename ${what}…`
        : act === 'assign' ? (rows.length === 1 ? `Set ${what} for this item…`
          : `Set ${what} for these ${rows.length} items…`)
          : '';
    const out = [];
    if (label) {
      out.push({
        label,
        run: () => {
          // Asked again HERE, not only when the menu was built: a menu opened
          // while editing stays on screen when the gate closes under it -- a
          // version flip -- and its write must not go through then. Nor in
          // another job: an open does not close it either.
          if (this._job !== job || this._headerAct(meta) !== act) return;
          this.host.classifyFromHeading?.(act, meta,
            act === 'assign' ? rowsNow(this.project.measurements, rows, HDR_FIELD[meta.type]) : rows);
        },
      });
      out.push('-');
    }
    out.push({
      label: 'Collapse all',
      run: () => {
        for (const fl of tree.keys()) this.collapsed.add(`fl\x00${fl}`);
        this.refresh();
      },
    });
    out.push({
      label: 'Expand all',
      run: () => { this.collapsed.clear(); this.refresh(); },
    });
    return out;
  }

  _headerMenu(meta, at) {
    this._openedMenu(this.host.showMenu?.(this._headerEntries(meta), at));
  }

  // ── renaming a heading, and filing the items under a blank one ──────
  //
  // A heading is not a thing of its own: it is the floor level, category or
  // sub-category its rows share, so renaming it rewrites that string on
  // every item that carries it, job-wide (js/core/classify.js
  // renameClassification). A blank heading -- NO FLOOR LEVEL, Uncategorized
  // -- has no name to change; its menu files the items listed under it
  // instead. Both ask in the desktop's form (host.askClassification) and
  // write one undo level. The form is not modal to the rest of the page the
  // way the desktop's is, so what it was asked about is checked again when
  // it is answered: the same job, the list still allowed to write.

  /** What the step did, said until the history moves past it (the host's
   *  sayStep; its plain say where it has none). */
  _sayStep(text) {
    if (this.host.sayStep) this.host.sayStep(text);
    else this.host.say?.(text);
  }

  /** Is the answer to a form still the answer for this heading? */
  _stillAsked(job, meta, act) {
    return job === this._job && this._headerAct(meta) === act;
  }

  /** The takeoff a heading's Rename and Set reach (desktop _takeoff_scope):
   *  in a job with other takeoffs, the one the web is in -- Main this round
   *  -- and its name as he reads it; null in a job with Main alone, whose
   *  Rename and Set are the whole job's, every word as before. */
  _takeoffScope() {
    const md = this.project.metadata;
    if (!hasOtherTakeoffs(md, this.project.measurements)) return null;
    return { id: WEB_TAKEOFF, label: takeoffListLabel(md, WEB_TAKEOFF) };
  }

  /** The work area he is in ('' none): the canvas's answer, handed in as
   *  host.workArea. A heading's Rename and Set reach that area's items only
   *  (desktop _rename_from_header / _assign_from_header). */
  _workAreaScope() {
    try { return String(this.host.workArea?.() || '').trim(); } catch { return ''; }
  }

  /**
   * Rename a floor level, category or sub-category from its heading (desktop
   * _rename_from_header). The whole job: renaming a heading is fixing a
   * name, and a name is the same name everywhere in the job -- except in a
   * job of several takeoffs, where a heading is the takeoff's the web is in
   * (Main), and the other takeoffs' items keep the old name (decision 6). A
   * Group section's 'Only the items in the group' waits until the web lists
   * Group sections (the user's decision 4).
   */
  async renameFromHeader(meta) {
    const field = HDR_FIELD[meta.type];
    if (!field) return;
    const what = HDR_WHAT[field];
    const fl = String(meta.fl || '');
    const old = classStrip({ floor_level: fl, category: meta.cat, sub_category: meta.sub }[field]);
    if (!old) return;
    const job = this._job;
    // A sub-category belongs to its category: the same 'Exterior' can sit
    // under Walls and under Doors, and renaming one is not renaming the other.
    const base = {};
    if (field === 'sub_category') base.category = classStrip(meta.cat);
    // Inside one takeoff of several, a heading is THAT takeoff's: its rename
    // is Main's alone, and the other takeoffs' items keep their name. A job
    // with only Main renames the whole job, as ever (no takeoff in the
    // scope, the form or the sentence).
    const tl = this._takeoffScope();
    if (tl) base.takeoff = tl.id;
    // ...and inside a work area, the area's: whatever the takeoffs. Its
    // items outside the area are not on screen to be renamed (desktop 3.11).
    const wa = this._workAreaScope();
    if (wa) base.work_area = wa;
    const listed = this._listedIds;
    const describe = opt => renameWhat(this.project.measurements, field, old, base, opt, listed,
      tl ? tl.label : '');
    const presets = { floor_level: FLOOR_LEVEL_PRESETS, category: CATEGORY_PRESETS }[field] || [];
    const { own, rest } = classLists(this.project.measurements, field, base.category ?? null, presets);
    const got = await this.host.askClassification?.({
      title: `Rename ${pyTitle(what)}`,
      label: tl ? `New name for the ${what} '${old}' in ${tl.label}:` : `New name for the ${what} '${old}':`,
      current: old, own, rest, describe, options: null,
      notes: renameNotes(field, old), old,
    });
    if (!got || !this._stillAsked(job, meta, 'rename')) return;
    let nu = got.name;
    if (classNameProblem(nu) || nu === old) return;
    const scope = { ...base };
    if (got.option) scope.group = got.option;
    const plan = classificationPlan(this.project.measurements, field, old, scope);
    if (!plan.length) {
      this.host.say?.(`Nothing is filed under '${old}' any more`);
      return;
    }
    // A name the job already has, in any capitals or spacing: a merge into
    // the spelling that is there -- asked first, No the default.
    let into = existingSpelling(this.project.measurements, field, nu, old, base.category ?? null);
    if (into !== null && tl
        && !planCounts(classificationPlan(this.project.measurements, field, into, base)).items) {
      // The job spells it that way, in another takeoff: this one takes the
      // job's spelling -- one floor, one name -- and nothing in it is
      // merged, so there is nothing to ask.
      nu = into;
      into = null;
    }
    if (into !== null) {
      const yes = await this.host.askYesNo?.(`Merge ${pyTitle(what)}`,
        mergeQuestion(this.project.measurements, field, plan, into, base));
      if (!yes || !this._stillAsked(job, meta, 'rename')) return;
      nu = into;
    }
    // The list's own state first: the rename rebuilds the list, and a
    // filter whose value has gone falls back to All without a word. One
    // Undo puts these back with the names (`also`).
    const was = [this.floorFilter, this.groupFilter];
    const folds = followRename(this, field, old, nu, scope);
    const also = [['attr', this, 'floorFilter', was[0], this.floorFilter],
      ['attr', this, 'groupFilter', was[1], this.groupFilter], ...folds];
    const counts = renameClassification(this.project, field, old, nu, scope,
      { followTool: this.host.followTool || null, also });
    if (!counts || !Object.keys(counts).length) return;
    this._sayStep(renameSaid(field, old, nu, into !== null, counts, tl ? tl.label : null));
  }

  /**
   * NO FLOOR LEVEL ▸ Set floor level for these items (and the same for
   * Uncategorized): file the rows listed under a blank heading (desktop
   * _assign_from_header). `rows` are the ones its menu named, as the job
   * holds them when the entry is chosen (classify.js rowsNow).
   */
  async assignFromHeader(meta, rows) {
    const field = HDR_FIELD[meta.type];
    if (field !== 'floor_level' && field !== 'category') return;
    const what = HDR_WHAT[field];
    const hdr = field === 'floor_level' ? 'NO FLOOR LEVEL' : 'Uncategorized';
    // Said, never silent: nothing filed must not read as filed.
    const gone = () => this.host.say?.(`Nothing is listed under ${hdr} any more`);
    const job = this._job;
    const store = this.project.measurements;
    const listed = (rows || []).filter(isClassRow);
    if (!listed.length) { gone(); return; }
    let unfiled = unfiledItems(store, field);
    // 'Every item with no floor' is every item of the takeoff the web is in:
    // the other takeoffs' are not on screen to be filed (decision 6).
    const tl = this._takeoffScope();
    // ...and of this work area, when he is in one (desktop 3.11: the list's
    // own test, in_listing).
    if (tl || this._workAreaScope()) unfiled = unfiled.filter(this._inList());
    const sheets = sheetsOfGroups(store);
    const filtered = this._filtering() || this.sheetOnly();
    const describe = opt => assignWhat(field, opt === 'job' ? unfiled : listed,
      opt !== 'job' && filtered, sheets);
    const presets = field === 'floor_level' ? FLOOR_LEVEL_PRESETS : CATEGORY_PRESETS;
    const { own, rest } = classLists(store, field, null, presets);
    const got = await this.host.askClassification?.({
      title: `Set ${pyTitle(what)}`,
      label: `${pyCapitalize(what)} for these items:`,
      current: '', own, rest, describe, options: assignOptions(field, listed, unfiled, tl ? tl.label : null),
      notes: [], old: null,
    });
    if (!got || !this._stillAsked(job, meta, 'assign')) return;
    let nu = got.name;
    if (classNameProblem(nu)) return;
    // Filing under a floor that exists, spelled however he typed it, is
    // filing under THAT floor -- never a look-alike second heading.
    nu = existingSpelling(this.project.measurements, field, nu, null) ?? nu;
    const targets = got.option === 'job' ? unfiled : listed;
    const tids = new Set(targets);
    // Nothing is left unfiled, so a list filtered to the blank would be
    // empty -- and fall back to All. It follows the items instead (and an
    // Undo puts it back on the blank with them).
    const also = [];
    if (!unfiled.some(m => !tids.has(m))) {
      if (field === 'floor_level' && this.floorFilter === '') {
        also.push(['attr', this, 'floorFilter', '', nu]);
        this.floorFilter = nu;
      } else if (field === 'category' && this.groupFilter === '') {
        also.push(['attr', this, 'groupFilter', '', nu]);
        this.groupFilter = nu;
      }
    }
    const counts = assignClassification(this.project, field, nu, targets, { also });
    if (!counts || !Object.keys(counts).length) {
      // Nothing was filed (every row it was asked about has gone since):
      // nor is the filter moved -- and he is told.
      for (const [, holder, name, was] of also) holder[name] = was;
      if (counts) gone();
      return;
    }
    this._sayStep(assignSaid(field, counts, nu));
  }

  /** The item as the totals see it (a multi-sheet item: the runs that count). */
  _counted(pageIdx, m) {
    if (!(m.group_id && !m.group_child) || !this._model) return m;
    const [q] = this._model.countedQty(pageIdx, m);
    return q === m.value ? m : { ...m, value: q };
  }

  /** Why an item is not in the totals, in his words. '' when it is. */
  _whyNotCounted(pageIdx, m) {
    if (!this._model || this._counts.get(m) !== false) return '';
    const md = this._model;
    const waiting = md.waitingReason(pageIdx, m);
    if (waiting) return `NOT COUNTED — ${waiting}.`;
    const rid = String(m.rev_id || '');
    return `NOT COUNTED — taken off on ${md.versionName(rid)}; `
      + `${md.pageLabel(pageIdx)} counts from ${md.versionName(md.workingVersionOf(pageIdx))}. `
      + 'It is kept, and it is not in your totals or any report.';
  }

  _emptyState() {
    const el = document.createElement('div');
    el.className = 'empty-list';
    if (this.floorFilter !== null || this.groupFilter !== null) {
      el.textContent = 'No items match the\ncurrent filters.';
    } else if (this.costFilter === 'labor') {
      el.textContent = 'No labor items.\n\nSet an item’s Type\nto Labor in its\nproperties dialog.';
    } else if (this.costFilter === 'material') {
      el.textContent = 'No material items.';
    } else if (this._workAreaScope()) {
      // An empty work area must not read as a lost job either.
      const aid = this._workAreaScope();
      const row = this._waInfo.get(aid);
      el.classList.add('takeoffs');
      el.textContent = emptyAreaWords(row ? row[1] : '');
    } else if (this._tl) {
      // An empty takeoff must not read as a lost job: which one it is, and
      // where the rest is (the desktop's words, but its 'right-click an
      // item there to move or copy it here': the web has no Move or Copy).
      const tl = this._tl;
      el.classList.add('takeoffs');
      el.textContent = `Nothing in ${tl.label} yet.\n\nWhat you draw now is filed in ${tl.label}. `
        + `This job also has ${tl.words}, worked on in the desktop app — not shown or totalled here.`;
    } else {
      el.textContent = 'No items yet.\n\nDraw with Area,\nPolyline or Count —\nor use the + button\nfor something that\nisn’t on a sheet.';
    }
    return el;
  }

  _repopulateFilters(floors, cats) {
    this._repop = true;
    fill(this.floorFilterEl, 'All Floors', floors, '(No Floor Level)', this.floorFilter);
    fill(this.groupFilterEl, 'All Groups', cats, '(Uncategorized)', this.groupFilter);
    this._repop = false;
    // The previously selected value may have vanished — an item was
    // recategorised, or he went into a work area with nothing under it.
    // Re-read rather than leaving a filter pointing at nothing -- and keep
    // what fell back for whoever made the list lose it to say
    // (takeFilterFallbacks; desktop _repopulate_tree_filters).
    for (const [which, cur, values] of [['floor', this.floorFilter, floors], ['group', this.groupFilter, cats]]) {
      if (cur !== null && cur !== undefined && !values.includes(cur)) this._filtersFell.push([which, cur]);
    }
    this.floorFilter = this.floorFilterEl.value === '\x00ALL' ? null : this.floorFilterEl.value;
    this.groupFilter = this.groupFilterEl.value === '\x00ALL' ? null : this.groupFilterEl.value;
  }

  /** [[which, value]] -- the floor and group filters that fell back to All
   *  in a rebuild since this was last asked, because the list no longer has
   *  their value; asking forgets them. (desktop take_filter_fallbacks) */
  takeFilterFallbacks() {
    const out = this._filtersFell;
    this._filtersFell = [];
    return out;
  }

  // ── the work area he is in: the AREA row ────────────────────────────

  /** The AREA row's rows, from the host: [[area id, name, the sheet's
   *  words, items, [r, g, b]]] of the takeoff he is in (desktop
   *  set_work_area_fn / _work_area_rows). [] with none. */
  _workAreaRows() {
    try { return [...(this.host.workAreaRows?.() || [])]; } catch { return []; }
  }

  /** The AREA chooser: Whole takeoff, then the takeoff's work areas (name ·
   *  sheet · items), showing the one he is in -- its colour in the square
   *  beside it. The row is on screen only when the takeoff has an area or
   *  he is in one (the iPad draws none: the desktop's + is not here).
   *  (desktop _sync_work_area_row) */
  _syncWorkAreaRow() {
    const rows = this._workAreaRows();
    const aid = this._workAreaScope();
    this._waInfo = new Map(rows.map(r => [r[0], r]));
    const sel = this.areaPickEl;
    if (!sel) return;
    this._waRepop = true;
    try {
      sel.textContent = '';
      const whole = document.createElement('option');
      whole.value = '';
      whole.textContent = '— Whole takeoff —';
      sel.appendChild(whole);
      let at = '';
      for (const [i, lbl, sheet, n, rgb] of rows) {
        const o = document.createElement('option');
        o.value = i;
        o.textContent = areaRowText(lbl, sheet, n);
        o.title = o.textContent;
        const [r, g, b] = areaComboRgb(rgb);
        o.dataset.rgb = `${r},${g},${b}`;
        sel.appendChild(o);
        if (i === aid) at = i;
      }
      sel.value = at;
      sel.disabled = !rows.length;
    } finally {
      this._waRepop = false;
    }
    const pickedOpt = sel.selectedOptions && sel.selectedOptions[0];
    if (this.areaSwatchEl) {
      const rgb = pickedOpt && pickedOpt.dataset.rgb;
      this.areaSwatchEl.style.background = rgb ? `rgb(${rgb})` : 'transparent';
      this.areaSwatchEl.hidden = !rgb;
    }
    if (this.areaMoreEl) this.areaMoreEl.disabled = !rows.length;
    if (this.areaBarEl) this.areaBarEl.hidden = !rows.length && !aid;
  }

  _groupHeader(kind, text, items, closed, hue, tree, key, meta) {
    const spec = {
      floor: { txt: 1.00, bg: 0.20, upper: true },
      cat: { txt: 0.78, bg: 0.10, upper: false },
      sub: { txt: 0.58, bg: 0.05, upper: false },
    }[kind];

    const el = document.createElement('div');
    el.className = `grp ${kind}`;
    el.style.background = mix(hue, spec.bg);
    if (kind === 'floor') el.style.borderLeftColor = mix(hue, 0.9);

    if (tree) el.appendChild(gutterEl(tree, mix(hue, 0.5)));

    const label = document.createElement('div');
    label.className = 'grp-label';
    label.style.color = mix(hue, spec.txt, '#9a9a9a');
    const disp = spec.upper ? text.toUpperCase() : text;
    label.textContent = `${closed ? '▸' : '▾'} ${disp}${closed ? `  (${items.length})` : ''}`;
    el.appendChild(label);

    // The desktop shows NO quantity on a tree header — a collapsed one shows
    // only the item count. Reproduce that: a rollup here would have to answer
    // "how much of what" for a group holding square feet, feet and each, and
    // the report engine is where that question is actually answered.
    const qty = document.createElement('span');
    qty.className = 'grp-qty';
    qty.textContent = closed ? '' : `${items.length}`;
    qty.title = `${items.length} item${items.length === 1 ? '' : 's'}`;
    el.appendChild(qty);

    el.title = this._headerTitle(meta);
    el.addEventListener('click', () => {
      if (this.collapsed.has(key)) this.collapsed.delete(key);
      else this.collapsed.add(key);
      this.refresh();
    });
    // Its menu: a finger held on it (an iPad sends no 'contextmenu' for
    // one), or the right button / a two-finger click. A finger's
    // 'contextmenu' (Chrome, Android) is the hold's: one menu, not two.
    // (A hold the lift's own time shows was a tap gives its menu back.)
    const hold = holdGesture(el, {
      onHold: at => this._headerMenu(meta, at),
      onTakeBack: () => this._closeMenu(),
    });
    el.addEventListener('contextmenu', ev => {
      ev.preventDefault();
      if (hold.busy()) return;
      this._headerMenu(meta, ev);
    });
    return el;
  }

  _itemRow(pageIdx, m, parity, hue, tree) {
    const solo = m.type === 'standalone';
    // A standalone always renders as visible: it draws nothing, so "hidden"
    // is meaningless, and isolating a drawn item must not grey out every
    // hand-added line in the estimate.
    const visible = solo ? true : m.visible !== false;

    // One sheet (the SHEET chip): the takeoff painted on the drawing on
    // screen, and a mark about THAT takeoff -- the item's first shape may be
    // on another sheet, counted from another of its drawings.
    const here = solo ? null : this._here.get(m) || null;
    const sheetPage = here ? this._sheetView.page : null;
    const countedHere = here ? countsHere(this._model, sheetPage, here) : null;
    const why = here
      ? (countedHere ? '' : notCountedHereWhy(this._model, sheetPage, pageIdx, m, here))
      : this._whyNotCounted(pageIdx, m);
    const el = document.createElement('div');
    el.className = `row${visible ? '' : ' hidden'}${why ? ' nc' : ''}`;
    el.dataset.id = m._uid;
    // A multi-sheet item's runs are lit through it (_lights).
    if (m.group_id) el.dataset.gid = String(m.group_id);
    if (why) el.title = why;
    el.style.background = parity === 0 ? '#191919' : '#1e1e1e';

    el.appendChild(gutterEl(tree, mix(hue, 0.5)));

    const dot = document.createElement('span');
    dot.className = 'dot';
    const c = m.color;
    dot.style.background = (Array.isArray(c) && c.length >= 3)
      ? `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`
      : '#4da6e8';
    el.appendChild(dot);

    const col = document.createElement('div');
    col.className = 'col';

    const nm = document.createElement('div');
    nm.className = 'nm';
    const badge = document.createElement('span');
    const labor = isLaborCost(m.cost_type);
    badge.className = `badge ${labor ? 'L' : 'M'}`;
    badge.textContent = labor ? 'L' : 'M';
    badge.title = labor ? 'Labor item' : 'Material item';
    nm.appendChild(badge);
    const nameSpan = document.createElement('span');
    nameSpan.textContent = displayName(m);
    nm.appendChild(nameSpan);
    // An item of a work area, listed in the whole takeoff (it is in its
    // totals) but drawn only inside its area: a square in the area's colour
    // says so, and a double-tap on the row goes in (desktop _item_row's
    // chip, 6.5). A tap on it says it -- an iPad shows no tooltip.
    const wa = workAreaOf(m);
    const inf = wa && !this._workAreaScope() ? this._waInfo.get(wa) : null;
    if (inf) {
      const chip = document.createElement('span');
      chip.className = 'wa-chip';
      const [cr, cg, cb] = areaChipRgb(inf[4]);
      chip.style.background = `rgb(${cr},${cg},${cb})`;
      chip.title = areaChipTip(inf[1], inf[2]);
      chip.addEventListener('click', ev => {
        ev.stopPropagation();
        this.host.say?.(chip.title.replace('\n', ' '));
      });
      nm.appendChild(chip);
    }
    if (why) {
      // Colour is never the only signal: the words say it.
      const tag = document.createElement('span');
      tag.className = 'nc-tag';
      // On one sheet, the desktop's ⊘: what is painted HERE is not counted
      // (the item may well be, from its shapes on other sheets). A finger
      // gets its sentence by a tap, which steps nothing.
      tag.textContent = here ? '⊘ NOT COUNTED' : 'NOT COUNTED';
      tag.title = why;
      if (here) {
        tag.addEventListener('click', ev => {
          ev.stopPropagation();
          this.host.say?.(why);
        });
      }
      nm.appendChild(tag);
    }
    col.appendChild(nm);

    // On one sheet: this sheet's quantity, then the whole item's, when that
    // is something else ('35.0 sq ft   ·  65.0 sq ft in all'); an item all
    // here, and counted, in the desktop's own words for it.
    const vs = here
      ? sheetValueStr(this._model, pageIdx, m, here, countedHere, this._sheetShapes)
      : valueString(this._counted(pageIdx, m));
    if (vs) {
      const v = document.createElement('div');
      v.className = 'val';
      v.textContent = vs;
      col.appendChild(v);
    }

    const notes = notesWithPurpose(m);
    if (notes) {
      const n = document.createElement('div');
      n.className = 'nt';
      n.textContent = notes.length > 70 ? `${notes.slice(0, 70)}…` : notes;
      col.appendChild(n);
    }

    const nMats = (m.associated_items || []).length;
    // An applied framing list (desktop R8): its lines no longer follow the shape
    const applied = isApplied(m);
    if (nMats || applied) {
      const mm = document.createElement('div');
      mm.className = 'mats';
      mm.textContent = `⊕ ${nMats} material${nMats !== 1 ? 's' : ''}${applied ? '  ·  applied' : ''}`;
      if (applied) {
        mm.title = 'Applied: this list stays as it is when the shape or the answers change. '
          + 'Edit it by hand in its materials, or Un-apply on the desktop.';
      }
      col.appendChild(mm);
    }
    el.appendChild(col);

    const side = document.createElement('div');
    side.className = 'side';
    const acts = document.createElement('div');
    acts.className = 'acts';
    // Hide and Materials both WRITE to the project — `visible` is a saved
    // field and setVisible goes through transact, so a stray click on the eye
    // in View Only would dirty the file and hide real takeoff from the
    // estimate. A control that would be refused is not shown at all.
    if (!solo && !this.host.readOnly?.()) {
      const matBtn = document.createElement('button');
      matBtn.className = 'act';
      matBtn.textContent = '⊕';
      matBtn.title = 'Manage associated materials';
      matBtn.addEventListener('click', ev => {
        ev.stopPropagation();
        this.host.openMaterials?.(m);
      });
      acts.appendChild(matBtn);

      const eye = document.createElement('button');
      eye.className = 'act eye';
      eye.textContent = visible ? '◉' : '◎';
      eye.title = visible ? 'Hide' : 'Show';
      eye.addEventListener('click', ev => {
        ev.stopPropagation();
        // Checked again HERE, not only when the row was built. `visible` is a
        // saved field written through transact(), and a row built while
        // editing was allowed stays in the DOM with a live handler when the
        // gate closes under it — which is exactly what a version flip does.
        if (this.host.readOnly?.()) return;
        this.project.setVisible([m._uid], !visible);
        this.refresh();
      });
      acts.appendChild(eye);
    }
    side.appendChild(acts);

    const pg = document.createElement('span');
    pg.className = `pg${solo ? ' solo' : ''}`;
    pg.textContent = solo ? 'no sheet' : this.host.pageLabel?.(pageIdx) ?? `Pag: ${pageIdx + 1}`;
    pg.title = solo
      ? 'Not drawn on any sheet — added by hand'
      : `Page ${pageIdx + 1}`;
    if (here) {
      // 'X1.0 +2': where the item lives, and that it reaches further. The
      // tooltip is the desktop's (its NOT COUNTED sentence is the tag's
      // here, in words that never call a counted item uncounted); a tap on
      // '+N' says the other sheets -- an iPad has no tooltip -- and steps
      // nothing.
      const w = sheetPageWords(this._model, pageIdx, m, here, countedHere, this._sheetPages);
      pg.textContent = w.text;
      pg.title = w.counts ? w.tip : w.tip.split('\n')[0];
      if (w.also.length) {
        pg.classList.add('also');
        const others = w.also.map(q => this._model.pageLabel(q)).join(', ');
        pg.addEventListener('click', ev => {
          ev.stopPropagation();
          this.host.say?.(`${displayName(m)} is also on ${others}`);
        });
      }
    }
    side.appendChild(pg);
    el.appendChild(side);

    el.addEventListener('click', ev => {
      this.host.selectItem?.(m, pageIdx, ev);
    });
    // A double-tap: Properties -- and, for an item of a work area he is not
    // in, into that area first, so the item is on screen and tappable
    // (desktop _enter_area_of, 6.5).
    el.addEventListener('dblclick', async () => {
      try { await this.host.enterAreaOf?.(m); } catch { /* Properties all the same */ }
      this.host.openProperties?.(m);
    });
    // The item menu: a finger held on the row, or the right button. Neither
    // touches the selection -- the desktop's right-click on a row does not
    // either (_ClickableRow: the press is the menu's, the row is not
    // clicked) -- and the hold's lift is swallowed, so it selects nothing.
    const hold = holdGesture(el, {
      onHold: at => this._openedMenu(this.host.showItemMenu?.(m, at)),
      onTakeBack: () => this._closeMenu(),
    });
    el.addEventListener('contextmenu', ev => {
      ev.preventDefault();
      if (hold.busy()) return;
      this._openedMenu(this.host.showItemMenu?.(m, ev));
    });
    return el;
  }

  /** Is the cost, floor or group filter taking anything out? */
  _filtering() {
    return this.costFilter !== 'all' || this.floorFilter !== null || this.groupFilter !== null;
  }

  /**
   * The job's nail plan for the footer (reports.js poolPlanOf over this
   * rebuild's model), asked again only when the job is not the one it was
   * asked of: a refresh that changed nothing (a filter, a fold, a page
   * turn, the SHEET chip) reuses it. What the plan reads is the store, the
   * metadata (revisions, the book) and how many sheets there are, so it is
   * kept against the project's change count (every edit, undo, redo and
   * booking moves it on) AND the very objects it read: an open replaces
   * them (and 'reset' fires inside it while the store is still empty, so a
   * plan asked then is never the opened job's). View state only: never
   * saved, never part of an undo level.
   */
  _footPlanNow() {
    const p = this.project;
    const md = this._model || {};
    // ...and the work area he is in: inside one, the plan is the area's
    // report's (its nails pooled over its own lines, desktop _open_report)
    const aid = this._workAreaScope();
    const key = [p, p.changeCount, p.measurements, p.metadata, p.pageCount, md.meas, md.md, md.n, aid];
    const had = this._footPlan;
    if (had && had.key.length === key.length && had.key.every((k, i) => k === key[i])) return had.plan;
    const plan = poolPlanOf(this._footProject(), this._model);
    this._footPlan = { key, plan };
    return plan;
  }

  /** What the footer's money is the Estimate of: the project, or inside a
   *  work area that area's report (reports.js workAreaReport) -- the report
   *  the toolbar's Report opens there, so the two agree to the cent. */
  _footProject() {
    const aid = this._workAreaScope();
    if (!aid) return this.project;
    const row = this._waInfo.get(aid);
    return workAreaReport(this.project, aid, row ? row[1] : '');
  }

  /** The name of the work area he is in, as its own report is titled
   *  ("Work area Kitchen"; "House · Work area Kitchen" in a job of several
   *  takeoffs): what the footer's money is of, inside it. */
  _footAreaName(aid) {
    const row = this._waInfo.get(aid);
    return areaReportName(row ? row[1] : aid, this._tl ? this._tl.label : null);
  }

  _updateFoot(pairs, wholeJob = false) {
    if (!this.footEl) return;
    // What the filters make of the money, in his words, for the hover text
    // (the estimator's decision of 2026-12-07). A floor or group filter
    // with ALL: the money is the Estimate filtered to that floor and trade
    // (reports.js footMoney adds the lines filed there under items the list
    // does not show). LAB or MAT: no report is filtered that way, and the
    // Labor Estimate / Material Takeoff sort the lines by their own type.
    const cf = this.costFilter || 'all';
    const placed = this.floorFilter != null || this.groupFilter != null;
    const filterNote = cf === 'labor'
      ? 'With LAB on, this is the money of the labor items listed and everything they carry, '
        + 'their material lines too. No report is filtered this way: the Labor Estimate counts '
        + 'every labor line, whatever item it is under, and no material lines.'
      : cf === 'material'
        ? 'With MAT on, this is the money of the material items listed and everything they carry, '
          + 'their labor lines too. No report is filtered this way: the Material Takeoff counts '
          + 'every material line, whatever item it is under, and no labor lines.'
        : placed
          ? 'With a floor or group filter on, this is the money of the Estimate Summary filtered '
            + 'to the same floor and trade: it also counts the lines filed on this floor or group '
            + 'under items that are not listed.'
          : '';
    // Nothing listed, nothing totalled. In a job of several takeoffs no
    // tooltip either: "Totals of the takeoff House only …" would stand over
    // totals that are not there -- and so would one such a job left on the
    // foot when the next job, with Main alone, lists nothing. A job with
    // Main alone otherwise keeps v31's foot to the letter: the tooltip it
    // had stays, as it did in v31 (Main-only = v31).
    // ...but a floor and group no item is on can still have lines filed on
    // it under other items: the Estimate filtered to them has money, and so
    // has the foot (below), with the hover text that says where it comes from.
    // (the filter's words go with the totals they were about: v31 left its
    // tooltip standing over an emptied foot, but a LAB / MAT / floor note
    // over the next filter's empty foot would speak of another filter)
    const clear = () => {
      this.footEl.textContent = '';
      if (this._tl || this._footSaidTakeoffs) this.footEl.title = '';
      else if (this._footSaidNote) {
        this.footEl.title = this.footEl.title.split('\n').filter(l => l !== this._footSaidNote).join('\n');
      }
      this._footSaidTakeoffs = false;
      this._footSaidNote = '';
    };
    if (!pairs.length && !(placed && cf === 'all')) { clear(); return; }
    // While the list shows one sheet the totals are still the whole job's
    // (the reports' and the exports'), and the line says so -- as filtered
    // when ALL / LAB / MAT, the floor or the group filter is narrowing them,
    // exactly as with the chip off: 'Whole job:' over a filtered total
    // would claim the job is that much.
    // In a job of several takeoffs the totals are the one the list is of,
    // always, and the line says which (this._tl, the rebuild's; none with
    // Main alone, where the words are as they were).
    const tl = this._tl || null;
    // Inside a work area the money is the AREA's alone (_footProject: its
    // own report's GRAND TOTAL), and the line names the area, whatever the
    // SHEET chip: neither "Whole job" nor the takeoff's name may stand over
    // it. (The desktop has no money footer: these words are the iPad's.)
    const aid = this._workAreaScope();
    const areaName = aid ? this._footAreaName(aid) : '';
    const lead = areaName
      ? `${areaName}${this._filtering() ? ', filtered' : ''}: `
      : tl
        ? `${tl.label} only${!wholeJob ? '' : this._filtering() ? ', all sheets, filtered' : ', all sheets'}: `
        : !wholeJob ? '' : this._filtering() ? 'Whole job, filtered: ' : 'Whole job: ';
    // Only what COUNTS is totalled: an item on a drawing its sheet is not
    // counted from is in no total, here or in any report. How many were left
    // out is said beside the total, so the two can be checked.
    const items = pairs.filter(([, m]) => this._counts.get(m) !== false)
      .map(([pg, m]) => this._counted(pg, m));
    const left = pairs.length - items.length;
    // unitTotals wants {qty, unit} entries. A raw measurement carries neither
    // — only `value` — so passing them straight in totalled nothing but the
    // hand-added standalone items.
    const totals = unitTotals(items.map(m => reportQty(m)).filter(Boolean));
    // The money is the Estimate Summary's GRAND TOTAL over these items
    // (reports.js footMoney, over the job's nail plan): each item's own line by the
    // reports' rule (itemCost: a count by its points, an array by its whole
    // dots, every pin -- a partition and a header too -- as one, an item on
    // no sheet by its typed quantity) and its materials, counted nails and
    // screws as the whole boxes the job buys -- none of either for a kind the
    // reports do not list (no quantity: a pitch). Adding each counted line's
    // share of a box said $770 where the Estimate said $813.00.
    // The pool plan is asked of this rebuild's own counting model (made at
    // the top of refresh(), in the same synchronous call, from this project's
    // store as it stands -- and the model holds the store, it caches nothing),
    // not of a second model made for the footer -- and only when the job
    // changed since the last time it was asked (_footPlanNow).
    // With a floor or group filter (and ALL) it is the Estimate filtered to
    // that floor and trade, to the cent: the listed items' money and the
    // lines filed there under items not listed (footMoney's filters).
    const cost = footMoney(this._footProject(), items, { model: this._model, plan: this._footPlanNow(),
      filters: { costFilter: this.costFilter, floorFilter: this.floorFilter, groupFilter: this.groupFilter } });
    // (nothing listed, and no line filed there either: nothing to say)
    if (!pairs.length && !moneyShows(cost)) { clear(); return; }
    const nc = left ? `   ·   ${left} not counted` : '';
    // ...and printed when the Estimate's GRAND TOTAL prints it: whenever it
    // is not zero to the cent, a credit too (the estimator's decision
    // 2026-12-05) -- "$-250". One item is "1 item", as the desktop's list
    // counts (TakeoffItemsPanel._n).
    this.footEl.textContent = lead + (!pairs.length ? `0 items   ·   ${money(cost)}`
      : moneyShows(cost)
        ? `${nWords(items.length, 'item')}   ·   ${totals}   ·   ${money(cost)}${nc}`
        : `${nWords(items.length, 'item')}   ·   ${totals}${nc}`);
    const why = [left
      ? `${left} item${left === 1 ? ' is' : 's are'} taken off on a drawing ${left === 1 ? 'its sheet does' : 'their sheets do'} not count from — marked NOT COUNTED above, and in no total.`
      : '', filterNote].filter(Boolean).join('\n');
    const one = !!tl && tl.others.length === 1;
    // (its own report's GRAND TOTAL only while no filter narrows it: under
    // a floor or group filter it is that report filtered, and under LAB /
    // MAT no report's -- the filter's own words, below, say which). That
    // report's GRAND TOTAL leaves the items' materials out when Include
    // associated materials is unticked, as the desktop 3.11's does (its
    // _grouped_html: money(entries, with_mats=inc_mats)) -- so the hover
    // names the tick the footer matches (Portal 2's v37 review MP37-2). And
    // the area's money buys its own whole boxes of the nails and screws
    // counted in it, so the areas' totals added up can come to more than the
    // whole job's (MP37-1).
    this.footEl.title = areaName
      ? `Totals of ${areaName} alone${this._filtering() ? '.'
        : ' — the GRAND TOTAL of its own report (Report on the area bar) with Include associated materials ticked.'} `
        + `${tl ? `The rest of ${tl.label} and ${tl.words} are` : 'The rest of the job is'} not in them.`
        + ' Each area buys its own whole boxes of the nails and screws counted in it, so the areas\' '
        + 'totals added up can come to more than the whole job\'s.'
        + `${why ? `\n${why}` : ''}`
      : tl
        ? `Totals of the takeoff ${tl.label} only — ${tl.words} ${one ? 'is' : 'are'} not in them; `
          + `the desktop app works on ${one ? 'it' : 'them'}.${why ? `\n${why}` : ''}`
        : why;
    // (a title wholly the footer's own, taken down whole when it empties)
    this._footSaidTakeoffs = !!tl || !!areaName;
    this._footSaidNote = filterNote;
  }
}

// ── helpers ───────────────────────────────────────────────────────────────

function fill(sel, allLabel, values, emptyLabel, current) {
  if (!sel) return;
  sel.textContent = '';
  const optAll = document.createElement('option');
  optAll.value = '\x00ALL';
  optAll.textContent = allLabel;
  sel.appendChild(optAll);
  for (const v of values) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = v === '' ? emptyLabel : v;
    sel.appendChild(o);
  }
  sel.value = current !== null && values.includes(current) ? current : '\x00ALL';
}

/**
 * The connector lines that make the tree read as a tree.
 *
 * Rows stack with no gap and carry no border, deliberately: a 1px separator
 * would cut every vertical and the elbows would stop joining up.
 */
function gutterEl(tree, color) {
  const el = document.createElement('span');
  el.className = 'gutter';
  if (!tree) return el;
  const COL = 12;
  const w = COL * (tree.elbow + 1);
  el.style.width = `${w}px`;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', String(w));
  svg.setAttribute('height', '100%');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.style.width = `${w}px`;
  const lines = [];
  tree.cols.forEach((on, d) => {
    if (on) lines.push([d * COL + 6, 0, d * COL + 6, '100%']);
  });
  const x = tree.elbow * COL + 6;
  lines.push([x, 0, x, tree.last ? '50%' : '100%']);
  lines.push([x, '50%', w, '50%']);
  for (const [x1, y1, x2, y2] of lines) {
    const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    ln.setAttribute('x1', String(x1)); ln.setAttribute('x2', String(x2));
    ln.setAttribute('y1', String(y1)); ln.setAttribute('y2', String(y2));
    ln.setAttribute('stroke', color);
    ln.setAttribute('stroke-width', '1');
    ln.setAttribute('shape-rendering', 'crispEdges');
    svg.appendChild(ln);
  }
  el.appendChild(svg);
  return el;
}

/**
 * The footer's whole dollars (web-only: the desktop's list has no footer),
 * rounded as Python rounds -- and the cents of an amount under half a dollar
 * either way, which in whole dollars read "$0" or "$-0" (3.11 review: a job
 * whose GRAND TOTAL is $-0.40 printed "$-0").
 */
function money(v) {
  let n = Number(v);
  if (Number.isNaN(n)) n = 0;
  const whole = pyFixed(n, 0, true);
  return `$${whole === '0' || whole === '-0' ? pyFixed(n, 2, true) : whole}`;
}

export { STANDALONE_PAGE };
