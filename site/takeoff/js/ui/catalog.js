// catalog.js — the materials catalog, its search, and its editor.
//
// The estimator types shorthand into any name box and the catalog answers.
// "248d", "d248", "2x4x8df" and "DF248" all have to find the same stud, so the
// matcher is not a substring search: every space-separated token must FIT the
// item somewhere, by one of six rules, and the fit's cost is what ranks it.
//
// That AND-across-tokens property is the whole design. Each extra word the
// estimator types narrows the list and never widens it, and the order the
// words come in never matters.
//
// Two layers merge at load, and the user's wins by code:
//   1. the bundled catalog shipped with the app
//   2. the user's own items, kept in this browser
// A user item with the same code as a bundled one REPLACES it, so a company
// price list overrides the generic figures without editing the shipped file.

import * as D from './dialogs.js';
import { pyRound, pyMoney, pyIntStr, pyFixed, qtCents, qtBoxTyped } from '../core/pyformat.js';
import { isLaborCost } from '../core/framing-lines.js';

const CATALOG_URL = new URL('../../data/materials_catalog.json', import.meta.url);
const USER_KEY = 'ptt.catalog.user.v1';
export const CATALOG_MAX_RESULTS = 40;

let _items = null;
let _index = null;
let _loading = null;
let _bundled = [];

// ── normalisation ─────────────────────────────────────────────────────────

/** One spelling for everything that is compared. */
export function catNorm(s) {
  return String(s ?? '').toLowerCase().replaceAll('×', 'x').trim();
}

// The x between two digits, dropped: "2x4x8" → "248". The digit before it is
// matched and put back ($1) rather than looked behind for: Safari before 16.4
// refuses a whole module with a look-behind in it, and the portal's copy of
// this app is held to that rule. The same matches — the digit after stays a
// look-ahead, never used up, so it can start the next one (tests/catalog-search.mjs).
const DIMSEP = /(\d)\s*[x×]\s*(?=\d)/g;
const RUNS = /\d+\/\d+|\d+|[a-z]+/g;              // fraction | digits | letters

/** A query token with the x between its dimensions dropped. */
export function fuseDims(token) {
  return String(token).replace(DIMSEP, '$1');
}

/** The dims as one typed run: [2,4,8] → "248". What "248d" is matched against. */
function digitKey(item) {
  const out = [];
  for (const d of item.dims || []) {
    const f = Number(d);
    if (!Number.isFinite(f)) continue;
    out.push(Number.isInteger(f) ? String(f) : String(f).replace('.', ''));
  }
  return out.join('');
}

/** Every word a query token may prefix-match. */
function catWords(item) {
  const words = [];
  for (const field of [item.name, item.code, item.trade, item.group]) {
    words.push(...catNorm(field).replaceAll(',', ' ').split(/\s+/));
  }
  // A whole tag counts as one word — "simpson" must find the HDU2.
  for (const t of item.tags || []) words.push(catNorm(t));
  // "8'" in a name should match a typed 8.
  for (const w of words.slice()) {
    if (w.endsWith("'") || w.endsWith('"')) words.push(w.replace(/['"]+$/, ''));
  }
  return words.filter(Boolean);
}

export function buildIndex(items) {
  const out = [];
  for (const it of items || []) {
    if (!it || typeof it !== 'object' || !it.name) continue;
    out.push({ it, words: catWords(it), digitkey: digitKey(it), code: catNorm(it.code) });
  }
  return out;
}

/**
 * How well one token fits one item. Lower is better; null means it does not
 * fit at all, which disqualifies the item outright.
 */
function tokenScore(token, words, digitkey, codeLc) {
  if (token === codeLc) return 0;                       // the code exactly
  if (codeLc.startsWith(token)) return 1;               // a code prefix
  if (digitkey && token === digitkey) return 2;         // the dims exactly
  for (const w of words) if (w.startsWith(token)) return 3;   // a word prefix
  if (/^\d+$/.test(token) && digitkey.startsWith(token)) return 4;
  // ...so "24" finds every 2x4; keep typing to narrow it.

  // The fused shorthand: "2x4x8" → "248", "248d", "d248". The pieces may come
  // in any order — digits must lead the dims or some word, letters and
  // fractions must lead some word.
  const fused = fuseDims(token);
  const runs = fused.match(RUNS) || [];
  if (runs.length < 2 && fused === token) return null;
  const digits = runs.filter(r => /^\d/.test(r) && !r.includes('/')).join('');
  const alphas = runs.filter(r => !/^\d/.test(r));
  const fracs = runs.filter(r => r.includes('/'));
  if (!runs.length || (!digits && !alphas.length && !fracs.length)) return null;
  if (digits && !(digitkey.startsWith(digits) || words.some(w => w.startsWith(digits)))) {
    return null;
  }
  for (const a of alphas) if (!words.some(w => w.startsWith(a))) return null;
  for (const f of fracs) if (!words.some(w => w.startsWith(f))) return null;
  return 4;
}

/**
 * Search the index. Every token must fit, so each extra word narrows.
 * Ranked by summed score, then by name length, then alphabetically — the
 * shortest name that fits is almost always the one meant.
 */
export function search(index, query, limit = CATALOG_MAX_RESULTS) {
  const tokens = catNorm(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const scored = [];
  for (const row of index) {
    let total = 0;
    let ok = true;
    for (const tok of tokens) {
      const sc = tokenScore(tok, row.words, row.digitkey, row.code);
      if (sc === null) { ok = false; break; }
      total += sc;
    }
    if (ok) scored.push([total, String(row.it.name || '').length, row.it]);
  }
  // The final tie-break is a CODE POINT comparison, not localeCompare.
  // Python sorts strings by code point; localeCompare uses locale collation,
  // which ignores punctuation and case differences that Python does not. Two
  // items scoring the same with the same name length would then come back in a
  // different order here than on the desktop — and the first result is what
  // the name box fills in, so that order is user-visible.
  scored.sort((a, b) => {
    if (a[0] !== b[0]) return a[0] - b[0];
    if (a[1] !== b[1]) return a[1] - b[1];
    const na = catNorm(a[2].name), nb = catNorm(b[2].name);
    return na < nb ? -1 : na > nb ? 1 : 0;
  });
  return scored.slice(0, limit).map(s => s[2]);
}

// ── coercion ──────────────────────────────────────────────────────────────

/**
 * A price from anywhere — a number, "5.25", "$1,200.00", or junk. The
 * desktop's _catalog_price: round(f, 2), Python's (a half cent to even).
 */
export function catalogPrice(v) {
  if (typeof v === 'number') {
    return Number.isFinite(v) ? pyRound(v, 2) : 0;
  }
  const s = String(v ?? '').replace(/[$,\s]/g, '');
  if (!s) return 0;
  const f = parseFloat(s);
  return Number.isFinite(f) ? pyRound(f, 2) : 0;
}

/** The catalog item form's price box: $0.00 to $999,999.00, 2 places
 *  (desktop catalog_item_form e_price). */
export const CATALOG_PRICE_MAX = 999999;

/**
 * The price the catalog's own item form keeps (desktop catalog_item_form:
 * round(e_price.value(), 2)). The box opens on the row's price as the
 * desktop's box holds a price put in it (setValue: to the cent, a half cent
 * away from zero, within $0.00..$999,999.00); left as it opened (`typed` ==
 * `shown`), or typed into with keys that make no number, that is the price.
 * Typed, it is what the desktop's box holds after the same keys: a third
 * decimal and a seventh whole digit refused, a minus not taken. The import
 * keeps catalogPrice as it is (_catalog_price does not clamp).
 */
export function catalogFormPrice(typed, stored = 0, shown = undefined) {
  const n = typeof stored === 'number' ? stored : catalogPrice(stored);   // float(price) on the desktop
  const opened = Math.min(Math.max(qtCents(n), 0), CATALOG_PRICE_MAX) + 0;
  const text = String(typed ?? '');
  if (shown !== undefined && text === String(shown)) return opened;
  return qtBoxTyped(text, 0, CATALOG_PRICE_MAX, opened);
}

/** A catalog row's kind as stored by this app: 'labor' or 'material', read
 *  by the one rule (isLaborCost: 'labor' in any capitals, spaces aside). */
export function kindValue(v) {
  return isLaborCost(v) ? 'labor' : 'material';
}

/** ...and as the catalog's Kind column says it (desktop C_KIND). */
export function kindWord(v) {
  return isLaborCost(v) ? 'Labor' : 'Material';
}

/** Match confidence: Low, Medium or High — anything else is blank. */
export function catalogConfidence(v) {
  const s = String(v ?? '').trim().toLowerCase();
  return { low: 'Low', medium: 'Medium', high: 'High' }[s] || '';
}

// ── load and merge ────────────────────────────────────────────────────────

function loadUserItems() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return { items: [], removed: [] };
    const d = JSON.parse(raw);
    if (Array.isArray(d)) return { items: d, removed: [] };
    return { items: d.items || [], removed: d.removed || [] };
  } catch {
    return { items: [], removed: [] };
  }
}

function saveUserItems(items, removed = []) {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify({ version: 1, items, removed }));
    return true;
  } catch {
    return false;
  }
}

/**
 * Load the catalog once. A failure is not fatal: the name boxes simply stop
 * suggesting, and the estimator types names by hand as they always could.
 */
export function loadCatalog() {
  if (_loading) return _loading;
  _loading = (async () => {
    let bundled = [];
    try {
      const res = await fetch(CATALOG_URL);
      if (res.ok) {
        const data = await res.json();
        bundled = Array.isArray(data) ? data : (data.items || []);
      }
    } catch { /* the bundled file is optional */ }

    const { items: userItems, removed } = loadUserItems();
    const byCode = new Map();
    const noCode = [];
    _bundled = bundled;
    for (const it of bundled) {
      const code = catNorm(it.code);
      if (code) byCode.set(code, it); else noCode.push(it);
    }
    // The user's own item with the same code REPLACES the bundled one.
    for (const it of userItems) {
      const code = catNorm(it.code);
      if (code) byCode.set(code, { ...it, _user: true });
      else noCode.push({ ...it, _user: true });
    }
    for (const code of removed) byCode.delete(catNorm(code));

    _items = [...byCode.values(), ...noCode];
    _index = buildIndex(_items);
    populateDatalist();
    return _items.length;
  })();
  return _loading;
}

export function catalogItems() { return _items || []; }
export function catalogIndex() { return _index || []; }
export function catalogReady() { return !!_index; }

/**
 * The identity two catalog rows merge on: the code when there is one, and the
 * name plus unit when there is not. Never the empty string, which is what a
 * code-less row's code normalises to.
 */
function mergeKey(it) {
  const code = catNorm(it && it.code);
  return code || `name:${catNorm(it && it.name)}|${catNorm(it && it.unit)}`;
}

export function findByCode(code) {
  const c = catNorm(code);
  return (_items || []).find(it => catNorm(it.code) === c) || null;
}

// ── My Materials: edit, delete and import (v38, the desktop 3.12's rules) ──

/** A key of a catalog row that is price information: any key naming a price or a cost (price, store_price, cost,
 *  unit_cost...), never cost_type -- that one key, exactly so spelled -- which says Labor or Material. The desktop's
 *  _catalog_is_price_key reads the same keys: an import keeps a stored price by it (keepPrice), so the two apps keep
 *  the same keys together. */
export function isPriceKey(k) {
  return k !== 'cost_type' && /price|cost/i.test(String(k));
}

/** `row` with only its keys `keep` says yes to. */
function onlyKeys(row, keep) {
  const out = {};
  for (const [k, v] of Object.entries(row || {})) if (keep(k)) out[k] = v;
  return out;
}

/** A price and what it was researched from (the desktop's _CATALOG_PRICE_RESEARCH): kept together or not at all. A
 *  stored price beside a store, a URL or a note from somewhere else would say where a number came from when it did
 *  not come from there. Any price or cost key is one of them too (isPriceKey). */
const PRICE_RESEARCH = new Set(['price', 'store_price', 'research_notes', 'store', 'store_item', 'confidence', 'url']);
const isPriceResearchKey = k => PRICE_RESEARCH.has(k) || isPriceKey(k);

/** A row's unit the way two rows are compared (the desktop's _catalog_unit): missing, blank, 0 or false is EA; only spaces is too. */
const unitOf = r => String((r && r.unit) || '').trim().toUpperCase() || 'EA';

/** `row` takes its price and what that price was researched from out of `stored` -- all of it: a field `stored` has
 *  not is none in `row` either, whatever the file said (the desktop's _catalog_keep_price). When `stored` holds no
 *  price and no research at all (a built-in at 0), there is nothing to keep together and the file's words stand.
 *  The stored values are carried raw, never read through a price box. */
function keepPrice(row, stored) {
  const keys = new Set([...PRICE_RESEARCH, ...Object.keys(stored).filter(isPriceKey)]);
  if ([...keys].every(k => stored[k] == null || stored[k] === '' || stored[k] === 0)) return;
  for (const k of new Set([...keys, ...Object.keys(row).filter(isPriceResearchKey)])) {
    if (k in stored) row[k] = stored[k]; else delete row[k];
  }
}

/** `removed` without `codes` (a re-add, an edit or an import of a code takes it back out of `removed`: the desktop's
 *  _upsert and _import -- else loadCatalog would drop the row again after merging it). */
function unremove(removed, ...codes) {
  const gone = new Set(codes.map(catNorm).filter(Boolean));
  return (removed || []).filter(c => !gone.has(catNorm(c)));
}

/**
 * Why `row` may not be saved over the catalog as it stands, or '' when it may: a code another row already uses (the
 * desktop's catalog_item_form: "is already taken"), or -- for a row with no code -- the name and unit of another of
 * his own rows with no code. `fromKey` is the key of the row being edited (its own code is allowed to stay); null for
 * a new row. Read against the stored list as it is now, not as the window opened.
 */
export function takenWords(row, fromKey, items = loadUserItems().items) {
  const key = mergeKey(row);
  if (key === fromKey) return '';
  const code = catNorm(row.code);
  if (code) {
    const other = items.some(i => catNorm(i.code) === code) || (_items || []).some(i => catNorm(i.code) === code);
    return other ? `${String(row.code).toUpperCase()} is already taken. Codes have to be unique.` : '';
  }
  // (...or, for a row whose unit is EA, one of his code-less rows of that name stored as EA or with a blank or no
  // unit: the import's lookup takes those for one row, so the form does too. A row of his stored with unit 0 or
  // false is one the import does not reach -- it adds an EA row beside it -- so neither does the form. The row
  // being edited is not counted against itself.)
  const name = catNorm(row.name);
  const eaTwin = i => unitOf(row) === 'EA' && ['ea', ''].includes(catNorm(i.unit));
  return items.some(i => mergeKey(i) === key
      || (mergeKey(i) !== fromKey && !catNorm(i.code) && catNorm(i.name) === name && eaTwin(i)))
    ? `“${row.name}” (${unitOf(row)}) is already one of your items with no code. Give this one a code, or edit that one.`
    : '';
}

/**
 * Write one row of the catalog form into My Materials (the stored list read fresh, now): the row it was opened on is
 * found by its OLD key and becomes `{...stored, ...patch}`, so every key the form does not show (store_price, url,
 * confidence, research notes...) is kept, as the desktop's catalog_item_form lays the form over the row; a changed key
 * moves the row, leaving no copy behind. Returns { ok, refused } -- refused: the words of a taken code (takenWords),
 * nothing written.
 */
export function saveCatalogRow(existing, patch) {
  const { items, removed } = loadUserItems();
  const fromKey = existing ? mergeKey(existing) : null;
  const refused = takenWords(patch, fromKey, items);
  if (refused) return { ok: false, refused };
  const idx = fromKey ? items.findIndex(i => mergeKey(i) === fromKey) : -1;
  const stored = idx >= 0 ? items[idx] : null;
  const row = { ...(stored || {}), ...patch };
  if (idx >= 0) items[idx] = row; else items.push(row);
  const ok = saveUserItems(items, unremove(removed, row.code, existing && existing.code));
  return { ok, refused: '' };
}

/**
 * Delete one of his own rows from My Materials, by its key (the stored list read fresh). A bundled row is never
 * touched (the owner's Q5: own rows only); a row of his that overrode a bundled one leaves the bundled one showing
 * again. Returns { ok, found }.
 */
export function deleteOwnRow(existing) {
  const { items, removed } = loadUserItems();
  const key = mergeKey(existing);
  const kept = items.filter(i => mergeKey(i) !== key);
  if (kept.length === items.length) return { ok: true, found: false };
  return { ok: saveUserItems(kept, removed), found: true };
}

/**
 * Merge rows read from a file into My Materials (the stored list read fresh). A row that matches a stored one (by
 * mergeKey; a row with no code whose unit is EA, blank or missing also finds his code-less row of that name stored as
 * EA or with no unit) becomes `{...stored, ...incoming}`: the file's keys win, every other stored key stays. A new row with no
 * price gets 0. A row of a CSV has only the columns the file has (parseCsv), so a missing column never wipes a stored
 * unit, kind, dims, tags or price; a new CSV row gets the defaults the CSV reader always gave. Keys beginning with '_'
 * are not kept (the desktop's import). Each imported code is taken back out of `removed`.
 *
 * A price and its research travel together (the desktop's 3.12 import, d007b64 and 9671b33): a row the file prices
 * brings the file's research and none of the stored row's (store_price, store, store item, confidence, URL, notes);
 * a row with no price ("price": null is none either, nor "" or only spaces; a 0 is a price) keeps the stored price AND all of its research, the file's
 * research for it dropped -- unless the file changes the row's unit: the stored price was for the old unit, so it is
 * no price for the new one, nor is its research; the row is 0 and the file's research stands. A row is held to what
 * he had BEFORE this import, never to an earlier row of this same file (the desktop's _import): a code listed twice
 * is held to his stored row both times, the last row the one written. Returns { ok, count, unitMoved } -- unitMoved:
 * the rows a price was left out of for a changed unit, a code listed twice said once, as its last row left it.
 */
export function importRows(incoming, { fromCsv = false } = {}) {
  const { items, removed } = loadUserItems();
  // Key on something that never collapses. Keying on the code alone mapped
  // EVERY code-less item to '', so a second import of a supplier CSV with no
  // code column silently destroyed all but one of the previous 300 rows.
  const byKey = new Map(items.map(i => [mergeKey(i), i]));
  // (what he had before this import: byKey is where the rows are written, and changes as the loop goes)
  const before = new Map(byKey);
  const codes = [];
  let count = 0;
  const movedKeys = new Set();
  for (const raw of incoming || []) {
    if (!raw || typeof raw !== 'object' || !raw.name) continue;
    const it = onlyKeys(raw, k => !k.startsWith('_'));
    // (a key that is there but empty, "price": null, is no price either -- desktop d007b64)
    // (nor is "" or only spaces, an empty Price cell's words. A 0 is a price.)
    if (it.price == null || (typeof it.price === 'string' && !it.price.trim())) delete it.price;
    else it.price = catalogPrice(it.price);
    // (a row is matched first by its own key, as the file spells it -- so a re-import of his own export puts every
    // row back on itself, even when he has one name twice, once EA and once with no unit -- then with no unit read
    // as EA, as the reader always made it. A row with no code whose unit is EA, blank or missing then also finds his
    // code-less row of that name stored as EA or with no unit; such a stand-in key is taken only when HIS row's
    // unitOf is EA too. (A unit of 0 or false gets no stand-in: a file that spells one name's unit both 0 and "0"
    // could then put two rows on one key.)
    // Without that a row he stored with no unit was never found again -- a re-import with no price wrote a new
    // row at 0 at HIS row's key, his price and research gone -- and a file row with EA left a second row beside
    // it. Only a lookup: a matched row is written back at its own key.)
    const tryKeys = [mergeKey(it), mergeKey('unit' in it ? it : { ...it, unit: 'EA' })];
    if (!catNorm(it.code) && unitOf(it) === 'EA') {
      for (const u of ['ea', '']) tryKeys.push(`name:${catNorm(it.name)}|${u}`);
    }
    const storedKey = tryKeys.find((k, i) => before.has(k) && (i === 0 || unitOf(before.get(k)) === 'EA'));
    const stored = storedKey === undefined ? undefined : before.get(storedKey);
    let row;
    let leftOut = false;
    if (stored) {
      const priceless = !('price' in it);
      const moved = priceless && 'unit' in it && unitOf(it) !== unitOf(stored);
      // (a price from the file, or a stored one that was for another unit: none of the stored research stays)
      row = { ...(priceless && !moved ? stored : onlyKeys(stored, k => !isPriceResearchKey(k))), ...it };
      if (moved) {
        row.price = 0;
        // (said only when there WAS a price to leave out)
        leftOut = !!catalogPrice(stored.price);
      } else if (priceless) keepPrice(row, stored);
      // (a unit that means the same -- EA, blank or missing, 0 or false -- is no change on a row with no code: his own
      // spelling stays, so the row's key is still the one it is written back at, and no two rows can come to share a
      // key. A row with a code is keyed by its code alone, so there a unit he holds as 0, false, null, blank or padded
      // (" box ") takes the file's written one, trimmed and in capitals: an EA file puts it right -- v39, the Portal's
      // MAT-L1. A unit he wrote out clean ("BOX", "EA") stays as he wrote it; a file's blank, 0, false, null or padded
      // " box " never undoes it.)
      if (!moved && 'unit' in it && unitOf(it) === unitOf(stored)) {
        const written = u => typeof u === 'string' && !!u.trim();
        const clean = u => written(u) && u === u.trim();
        if (catNorm(stored.code) && !clean(stored.unit) && written(it.unit)) row.unit = it.unit.trim().toUpperCase();
        else if ('unit' in stored) row.unit = stored.unit; else delete row.unit;
      }
    } else {
      row = { ...(fromCsv ? { code: '', unit: 'EA', price: 0, trade: '', group: '', kind: 'material', dims: [], tags: [] } : {}), ...it };
      if (!('price' in row)) row.price = 0;
    }
    // (a row with a code given a padded unit by the file -- new, or another unit -- takes it trimmed and in capitals,
    // as the same unit above does: so the same file imported again changes nothing. A clean "box" stays as written.)
    if (catNorm(row.code) && typeof row.unit === 'string' && row.unit === it.unit && row.unit.trim() && row.unit !== row.unit.trim()) {
      row.unit = row.unit.trim().toUpperCase();
    }
    // (a matched row stays where it was in the list; its key is the stored one)
    const key = stored ? storedKey : mergeKey(row);
    byKey.set(key, row);
    if (leftOut) movedKeys.add(key); else movedKeys.delete(key);
    codes.push(row.code);
    count += 1;
  }
  return { ok: saveUserItems([...byKey.values()], unremove(removed, ...codes)), count, unitMoved: movedKeys.size };
}

/** What Export mine… writes: { name, text } -- every row as stored, prices and research too (as v37 wrote it). */
export function exportPayload() {
  const { items, removed } = loadUserItems();
  return { name: 'My Materials.json',
    text: JSON.stringify({ version: 1, _about: 'Professional Takeoff Tools user catalog', items, removed }, null, 1) };
}

/**
 * The <datalist> the name boxes use. A datalist is capped deliberately: the
 * browser's own dropdown is fine for a few hundred entries and unusable at
 * two thousand, and the real search runs through search() anyway.
 */
function populateDatalist() {
  let dl = document.getElementById('catalogNames');
  if (!dl) {
    dl = document.createElement('datalist');
    dl.id = 'catalogNames';
    document.body.appendChild(dl);
  }
  dl.textContent = '';
  const seen = new Set();
  for (const it of _items || []) {
    const n = String(it.name || '');
    if (!n || seen.has(n)) continue;
    seen.add(n);
    const o = document.createElement('option');
    o.value = n;
    if (it.code) o.label = it.code;
    dl.appendChild(o);
    if (seen.size >= 800) break;
  }
}

/**
 * Attach a live catalog search to a text input.
 * Returns a detach function. The chosen record is handed to `onPick`.
 */
export function attachSearch(inputEl, onPick, { limit = 12 } = {}) {
  const pop = document.createElement('div');
  pop.className = 'ctx-menu';
  pop.hidden = true;
  pop.style.maxHeight = '280px';
  pop.style.overflowY = 'auto';
  document.body.appendChild(pop);

  let rows = [];
  let active = -1;

  const render = () => {
    pop.textContent = '';
    rows.forEach((it, i) => {
      const b = document.createElement('button');
      b.innerHTML = '';
      b.textContent = `${it.name}`;
      const tag = document.createElement('span');
      tag.style.cssText = 'float:right;color:#7d7d7d;font-size:11px;margin-left:12px';
      tag.textContent = [it.code, it.unit, it.price ? pyMoney(catalogPrice(it.price)) : '']
        .filter(Boolean).join('  ·  ');
      b.appendChild(tag);
      if (i === active) b.style.background = 'var(--accent)';
      b.addEventListener('mousedown', ev => {
        ev.preventDefault();
        choose(it);
      });
      pop.appendChild(b);
    });
    if (!rows.length) { pop.hidden = true; return; }
    const r = inputEl.getBoundingClientRect();
    pop.style.left = `${r.left}px`;
    pop.style.top = `${r.bottom + 2}px`;
    pop.style.minWidth = `${Math.max(260, r.width)}px`;
    pop.hidden = false;
  };

  const choose = it => {
    inputEl.value = it.name;
    pop.hidden = true;
    rows = []; active = -1;
    onPick?.(it);
    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
  };

  const onInput = () => {
    if (!_index) { pop.hidden = true; return; }
    rows = search(_index, inputEl.value, limit);
    active = rows.length ? 0 : -1;
    render();
  };
  const onKey = ev => {
    if (pop.hidden || !rows.length) return;
    if (ev.key === 'ArrowDown') { active = (active + 1) % rows.length; render(); ev.preventDefault(); }
    else if (ev.key === 'ArrowUp') { active = (active - 1 + rows.length) % rows.length; render(); ev.preventDefault(); }
    else if (ev.key === 'Enter' && active >= 0) { choose(rows[active]); ev.preventDefault(); }
    else if (ev.key === 'Escape') { pop.hidden = true; }
  };
  const onBlur = () => setTimeout(() => { pop.hidden = true; }, 120);

  inputEl.addEventListener('input', onInput);
  inputEl.addEventListener('keydown', onKey);
  inputEl.addEventListener('blur', onBlur);

  return () => {
    inputEl.removeEventListener('input', onInput);
    inputEl.removeEventListener('keydown', onKey);
    inputEl.removeEventListener('blur', onBlur);
    pop.remove();
  };
}

// ── the editor ────────────────────────────────────────────────────────────

const COLUMNS = [
  ['name', 'Name', 260], ['code', 'Code', 90], ['unit', 'Unit', 70],
  ['price', 'Price', 80], ['trade', 'Trade', 110], ['group', 'Group', 140],
  ['kind', 'Kind', 80],
];

export async function openCatalog() {
  await loadCatalog();
  await D.showDialog(close => {
    const body = D.el('div');

    const bar = D.el('div');
    bar.style.cssText = 'display:flex;gap:8px;align-items:center;margin-bottom:10px';
    const q = D.input('', 'text');
    q.placeholder = 'Search — try 248d, 2x4x8, simpson, 1/2 cdx…';
    q.style.cssText = 'flex:1;background:#1c1c1c;color:#dedede;border:1px solid #303030;border-radius:5px;padding:7px 9px;font:inherit';
    const count = D.el('span', 'hint');
    count.style.cssText = 'white-space:nowrap;color:#7d7d7d';
    bar.append(q, count);
    body.appendChild(bar);

    const wrap = D.el('div');
    wrap.style.cssText = 'max-height:52vh;overflow:auto;border:1px solid #2c2c2c;border-radius:6px';
    const table = D.el('table', 'grid');
    const thead = D.el('thead');
    const hr = D.el('tr');
    for (const [, label, w] of COLUMNS) {
      const th = D.el('th', null, label);
      th.style.width = `${w}px`;
      hr.appendChild(th);
    }
    thead.appendChild(hr);
    table.appendChild(thead);
    const tb = D.el('tbody');
    table.appendChild(tb);
    wrap.appendChild(table);
    body.appendChild(wrap);

    const draw = () => {
      const list = q.value.trim()
        ? search(_index, q.value, 300)
        : (_items || []).slice(0, 300);
      tb.textContent = '';
      for (const it of list) {
        const tr = D.el('tr');
        for (const [key] of COLUMNS) {
          let v = it[key];
          // The desktop's catalog table (MaterialsCatalogDialog._fill_row):
          // f"{price:.2f}" -- half to even, no thousands commas -- after the web's '$'.
          if (key === 'price') v = catalogPrice(v) ? `$${pyFixed(catalogPrice(v), 2)}` : '—';
          // ...and its Kind column: "Labor" for 'labor' in any capitals (the
          // one rule, isLaborCost), else "Material" -- never the raw word
          if (key === 'kind') v = kindWord(v);
          const td = D.el('td', key === 'price' ? 'num' : null, String(v ?? ''));
          if (it._user) td.style.color = '#c8d98f';
          tr.appendChild(td);
        }
        tr.title = it._user ? 'Your own item — overrides the bundled catalog' : '';
        tr.addEventListener('dblclick', () => editItem(it, draw));
        tb.appendChild(tr);
      }
      count.textContent = q.value.trim()
        ? `${list.length} match${list.length === 1 ? '' : 'es'}`
        : `${pyIntStr((_items || []).length, true)} items`;
    };
    q.addEventListener('input', draw);
    draw();

    const note = D.el('div', 'hint');
    note.style.cssText = 'margin-top:8px;color:#606060';
    note.textContent =
      'Your own items are kept in this browser and override a bundled item with the same code. ' +
      'Double-click a row to edit it.';
    body.appendChild(note);

    return D.dlg({
      title: 'Materials Catalog',
      wide: true,
      body,
      buttons: [
        D.button('Add item…', '', () => editItem(null, draw)),
        D.button('Export mine…', '', exportUser),
        D.button('Import…', '', () => importUser(draw)),
        D.button('Close', 'primary', () => close(true)),
      ],
    });
  });
}

const COULD_NOT_SAVE = 'This browser would not store the catalog change. Private browsing or a full '
  + 'storage quota will do that. Export your items to keep them.';

async function editItem(existing, refresh) {
  const ex = existing || {};
  // one of his own rows (not a bundled one, Q5) can be deleted from its form
  const own = !!(existing && existing._user);
  const patch = await D.showDialog(close => {
    const form = D.el('div', 'form');
    const name = D.field(form, 'Name', D.input(ex.name || ''));
    const code = D.field(form, 'Code', D.input(ex.code || ''),
      'Codes have to be unique. A bundled item saved here becomes your own, and yours overrides it.');
    const unit = D.field(form, 'Unit', D.input(ex.unit || 'EA'));
    const unitOpened = unit.value;
    const price = D.field(form, 'Price',
      D.input(String(catalogPrice(ex.price) || ''), 'number', { step: '0.01', min: '0' }));
    const priceOpened = price.value;
    D.holdAsDesktopBox(price, 0, CATALOG_PRICE_MAX);
    const trade = D.field(form, 'Trade', D.input(ex.trade || ''));
    const group = D.field(form, 'Group', D.input(ex.group || ''));
    // 'Labor', 'LABOR' or ' labor ' opens on Labor (the one rule): a
    // select given a value none of its options has shows nothing, and Save
    // then wrote '' -- a material row
    const kind = D.field(form, 'Kind',
      D.select([['material', 'Material'], ['labor', 'Labor']], kindValue(ex.kind)));
    const dims = D.field(form, 'Dimensions', D.input((ex.dims || []).join(' x ')),
      'Numbers separated by x — 2 x 4 x 8. Used by the shorthand search.');
    const tags = D.field(form, 'Tags', D.input((ex.tags || []).join(', ')),
      'Other words that should find this item.');

    return D.dlg({
      title: existing ? 'Edit Catalog Item' : 'New Catalog Item',
      body: form,
      buttons: [
        ...(own ? [D.button('Delete', 'danger', () => close({ delete: true }))] : []),
        D.button('Cancel', '', () => close(null)),
        D.button('Save', 'primary', async () => {
          const n = name.value.trim();
          if (!n) { name.focus(); return; }
          price.settleKeys?.();
          const out = {
            name: n,
            code: code.value.trim().toUpperCase(),
            unit: unit.value.trim().toUpperCase() || 'EA',
            price: catalogFormPrice(price.value, ex.price, priceOpened),
            trade: trade.value.trim(),
            group: group.value.trim(),
            kind: kind.value,
            // An empty field must not become [0] — that gives the item a
            // digitkey of "0" and makes it answer to a typed zero.
            dims: dims.value.split(/[x×,\s]+/).map(s => s.trim())
              .filter(Boolean).map(Number).filter(n => Number.isFinite(n) && n > 0),
            tags: tags.value.split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
          };
          // (a code-less row he opened whose Unit box is left as it opened keeps a unit he wrote out ("ea", "Box")
          // or no unit at all, as the import does; a unit retyped is written as typed, in capitals, so "Box" retyped
          // "BOX" is BOX. A unit of 0, false, null, blank or with spaces round it is put right, in capitals, as v38's
          // form did -- unless, the unit meaning the same (EA, blank, none, 0 or false all mean EA; " box " and "box"
          // mean BOX), that would be refused beside another row of his of that name and his own would not, so a price
          // edit of one of two rows of one name never runs into the other. A row with a code is keyed by its code, so
          // there the form writes the unit as typed, as the import puts a 0 right.)
          const fromKey = existing ? mergeKey(existing) : null;
          if (existing && !out.code && !catNorm(ex.code) && unitOf(out) === unitOf(ex)) {
            const kept = { ...out };
            if ('unit' in ex) kept.unit = ex.unit; else delete kept.unit;
            const written = typeof ex.unit === 'string' && !!ex.unit.trim() && ex.unit === ex.unit.trim();
            const left = unit.value === unitOpened;
            if ((left && (written || !('unit' in ex))) || (takenWords(out, fromKey) && !takenWords(kept, fromKey))) {
              if ('unit' in kept) out.unit = kept.unit; else delete out.unit;
            }
          }
          // a code another row uses is refused and the form stays open (desktop catalog_item_form)
          const taken = takenWords(out, fromKey);
          if (taken) { await D.alertDialog('Code in use', taken); code.focus(); return; }
          close(out);
        }),
      ],
    });
  });
  if (!patch) return;

  if (patch.delete) {
    const over = !!_bundled.find(b => catNorm(b.code) && catNorm(b.code) === catNorm(ex.code));
    const yes = await D.confirmDialog('Delete',
      `Delete “${ex.name || ex.code || ''}” from your catalog?`
        + (over ? '\n\nThe bundled item with the same code shows again.' : ''),
      { okLabel: 'Delete', danger: true });
    if (yes !== true) return;
    if (!deleteOwnRow(ex).ok) { await D.alertDialog('Could not save', COULD_NOT_SAVE); return; }
  } else {
    const r = saveCatalogRow(existing, patch);
    if (r.refused) { await D.alertDialog('Code in use', r.refused); return; }
    if (!r.ok) { await D.alertDialog('Could not save', COULD_NOT_SAVE); return; }
  }
  _loading = null;
  await loadCatalog();
  refresh?.();
}

function exportUser() {
  const { name, text } = exportPayload();
  const blob = new Blob([text], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

async function importUser(refresh) {
  const file = await new Promise(res => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = '.json,.csv';
    i.addEventListener('change', () => res(i.files[0] || null));
    i.click();
  });
  if (!file) return;
  try {
    const text = await file.text();
    const fromCsv = file.name.toLowerCase().endsWith('.csv');
    let incoming;
    if (fromCsv) incoming = parseCsv(text);
    else {
      const d = JSON.parse(text);
      incoming = Array.isArray(d) ? d : (d.items || []);
    }
    const r = importRows(incoming, { fromCsv });
    if (!r.ok) { await D.alertDialog('Could not save', COULD_NOT_SAVE); return; }
    _loading = null;
    await loadCatalog();
    refresh?.();
    // (the desktop's words for a price left out for a changed unit)
    await D.alertDialog('Imported', `${r.count} item${r.count === 1 ? '' : 's'} imported.`
      + (r.unitMoved ? `\n\n${r.unitMoved} row(s) had no price and a different unit; the old price was for the old `
        + 'unit, so those were left blank.' : ''));
  } catch (err) {
    await D.alertDialog('Could not import', err.message);
  }
}

/**
 * A forgiving CSV reader: any column order, header names matched loosely. A row has only the keys whose columns
 * the file has (so an import never wipes what a missing column would have said: the unit, the kind, dims, tags, the
 * price); the desktop's own export is read too (its "Avg Price", its Tags joined by ";" and its Dims by "x", and its
 * price-research columns: Store, Store Item Name, Match Confidence, Research Notes, URL, Store Price -- a research cell
 * left empty is no key, as on the desktop, so a priced row brings only the research the file gives it).
 */
export function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return [];
  const split = line => {
    const out = [];
    let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur);
    return out;
  };
  const head = split(lines[0].replace(/^\uFEFF/, '')).map(h => h.trim().toLowerCase());
  const col = names => head.findIndex(h => names.includes(h));
  const iName = col(['name', 'item', 'description']);
  const iCode = col(['code', 'sku', 'id']);
  const iUnit = col(['unit', 'uom']);
  const iPrice = col(['price', 'cost', 'unit price', 'unit cost', 'avg price']);
  const iTrade = col(['trade', 'division']);
  const iGroup = col(['group', 'category']);
  const iKind = col(['kind', 'type']);
  const iTags = col(['tags', 'search words']);
  const iDims = col(['dims', 'dimensions', 'size']);
  // (the desktop's _CSV_HEADER_ALIASES for the price research)
  const research = [
    ['store', col(['store', 'store name', 'storename', 'vendor']), v => v],
    ['store_item', col(['store item name', 'store item', 'storeitemname']), v => v],
    ['confidence', col(['match confidence', 'confidence', 'match']), catalogConfidence],
    ['research_notes', col(['research notes', 'researchnotes', 'notes']), v => v],
    ['url', col(['url', 'link', 'website']), v => v],
    ['store_price', col(['store price', 'storeprice']), catalogPrice],
  ].filter(([, i]) => i >= 0);
  const out = [];
  for (const line of lines.slice(1)) {
    const c = split(line);
    const name = (c[iName] || '').trim();
    if (!name) continue;
    const row = { name };
    if (iCode >= 0) row.code = (c[iCode] || '').trim().toUpperCase();
    // (a cell of spaces is EA too, as an empty one is)
    if (iUnit >= 0) row.unit = (c[iUnit] || '').trim().toUpperCase() || 'EA';
    // (an empty Price cell is no price, as an empty research cell is no key: the stored price stays)
    if (iPrice >= 0 && (c[iPrice] || '').trim()) row.price = catalogPrice(c[iPrice]);
    if (iTrade >= 0) row.trade = (c[iTrade] || '').trim();
    if (iGroup >= 0) row.group = (c[iGroup] || '').trim();
    if (iKind >= 0) row.kind = kindValue(c[iKind]);
    if (iDims >= 0) {
      row.dims = String(c[iDims] || '').split(/[x×,;\s]+/).map(s => s.trim())
        .filter(Boolean).map(Number).filter(n => Number.isFinite(n) && n > 0);
    }
    if (iTags >= 0) row.tags = String(c[iTags] || '').split(/[;,]/).map(s => s.trim()).filter(Boolean);
    for (const [key, i, read] of research) {
      const v = (c[i] || '').trim();
      if (v) row[key] = read(v);
    }
    out.push(row);
  }
  return out;
}
