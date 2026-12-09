// framing-lines.js — what a framed item's material lines ARE, as the
// desktop's framing engine names them (framing.py). Pure: no DOM, no project.
//
// This app has no framing engine. It never works a line out. But it edits
// and deletes the lines the desktop worked out, and the desktop remembers
// what he did to them by IDENTITY, not by position:
//
//   framing_suppressed   line KEYS he removed in the Materials manager
//                        (line_key: name|code|unit|purpose stem)
//   framing_excluded     what a line he chose 'Do not include' for is FOR
//                        (line_role: "use:<purpose stem>[|second word]")
//   framing_line_adds    {role: {n, mode, ...}}: an extra on top of a line
//   framing_applied      the list frozen by Apply; each frozen line carries
//                        its index as an INT mark
//
// Every function below is a port of the framing.py function of the same
// name, and tests/framing-lines.mjs runs both over the same lines: the
// Python is imported from the desktop's own framing.py, not copied.
//
// Also here: the round-4 nail and screw COUNTS. A framed item made since
// then counts its nails (1,841 EA, box_of 2,500); the job's totals buy the
// boxes once for the whole job (framing.pool_boxes, the desktop's
// _counted_box_of / _job_boxes / _count_words).

import { pyFixed, pyG, pyIntStr, pyRound, pyRoundInt, pyStrFloat } from './pyformat.js';

// ── Python's string rules, where they differ from JavaScript's ──────────

// str.split() / str.strip() whitespace (str.isspace): JavaScript's \s has
// U+FEFF and lacks U+001C-U+001F and U+0085.
const PY_WS = '\\t\\n\\v\\f\\r \\x1c-\\x1f\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';
const WS_RUN = new RegExp(`[${PY_WS}]+`, 'u');

/** str.split() with no argument. */
function pySplit(s) {
  return String(s).split(WS_RUN).filter(Boolean);
}

/** Is the one UTF-16 unit `c` (a char code) whitespace to Python's
 *  str.strip()? The PY_WS set, one character at a time. */
function isPyWs(c) {
  return (c >= 0x09 && c <= 0x0d) || c === 0x20 || (c >= 0x1c && c <= 0x1f) || c === 0x85
    || c === 0xa0 || c === 0x1680 || (c >= 0x2000 && c <= 0x200a) || c === 0x2028
    || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000;
}

/** str.strip() with no argument -- walked in from both ends, so a long
 *  run of spaces INSIDE a name costs one look per character (a regex
 *  `[ws]+$` tried it again from every space of the run: 100,000 spaces
 *  between two letters took seconds). */
function pyStrip(s) {
  s = String(s);
  let a = 0;
  let b = s.length;
  while (a < b && isPyWs(s.charCodeAt(a))) a += 1;
  while (b > a && isPyWs(s.charCodeAt(b - 1))) b -= 1;
  return a === 0 && b === s.length ? s : s.slice(a, b);
}

/** Python's truth for a stored value: '', 0, null, false, [] and {} are false. */
function pyTruthy(v) {
  if (!v) return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object') return Object.keys(v).length > 0;
  return true;
}

/** str(x) of what a JSON file holds (None, True, a float...). */
function pyStr(v) {
  if (v === null || v === undefined) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : pyStrFloat(v);
  return String(v);
}

/** str(x or "") */
function orBlank(v) {
  return pyTruthy(v) ? pyStr(v) : '';
}

// ── identities ───────────────────────────────────────────────────────────

/** framing._purpose_stem: what a purpose is ABOUT, numbers out, singular. */
export function purposeStem(purpose) {
  let s = orBlank(purpose);
  s = s.split(' — ')[0].split(' (')[0];
  s = s.replace(/\p{Nd}+(?:[.,/]\p{Nd}+)*/gu, '');
  s = s.replace(/[^A-Za-z&/ ]+/g, ' ');
  s = pyStrip(pySplit(s).join(' ')).toLowerCase();
  // the Python's 's after a letter', written without a look-behind (Safari
  // before 16.4 refuses a module holding one)
  s = s.replace(/([a-z])s\b/g, '$1');
  return s;
}

/** framing.normalize_key: a line key with its purpose segment stemmed. */
export function normalizeKey(key) {
  const k = orBlank(key);
  const parts = k.split('|');
  if (parts.length < 4) return k;
  return `${parts.slice(0, 3).join('|')}|${purposeStem(parts.slice(3).join('|'))}`;
}

/** framing.line_key: the engine identity of a material line. */
export function lineKey(ai) {
  const a = ai || {};
  if (pyTruthy(a.framing_key)) return normalizeKey(a.framing_key);
  return `${pyStr(a.name)}|${pyStr(a.catalog_code)}|${pyStr(a.unit)}|${purposeStem(a.purpose)}`;
}

export const ROLE_PREFIX = 'use:';
export const OLD_ROLE_PREFIX = 'for:';

const SHARED_PURPOSES = new Set(['', 'nail', 'girder post', 'opening header', 'sill plate',
  'subfloor', 'underlayment', 'guard post', 'roof trusse', 'ridge']);
const KEEPS_KIND = new Set(['header', 'beam you placed']);
const KEEPS_MODEL = new Set(['hanger you placed', 'hold down you placed', 'bearing plate you placed']);
const PURPOSE_ALIASES = {
  'blocking panel': 'blocking',
  'built up girder': 'girder',
  'header ply': 'header',
  'ridge board': 'ridge',
  'structural ridge beam': 'ridge',
};
const WALL_OWN_HEADER = 'use:header|sawn';
const ALIAS_DEFAULT_KIND = { header: 'sawn', ridge: 'board' };
const KIND_WORDS = { sawn: 'DF' };
const BOARD_WORDS = new Set(['df', 'pt', 'hf', 'spf', 'syp', 'cedar', 'redwood', 'select',
  'exposed', 'lvl', 'lsl', 'psl', 'glb', 'glulam', 'tji', 'rim', 'board', 'stud']);
const OLD_SOLID_HEADER = 'use:header|df';
const MARKED_SOLID_HEADER = 'use:header|marked solid';

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

function keepsKind(stem) {
  const s = orBlank(stem);
  return KEEPS_KIND.has(s) || KEEPS_MODEL.has(s);
}

function nameFamily(name) {
  const out = [];
  for (let tok of pySplit(orBlank(name).replace(/"/g, ' '))) {
    if (/\p{Nd}/u.test(tok)) continue;
    tok = tok.replace(/[^A-Za-z&/]+/g, '').toLowerCase();
    if (!tok || tok === 'x' || tok === '/') continue;
    out.push(tok.replace(/([a-z])s$/, '$1'));
  }
  return out.join(' ');
}

function kindClass(family, unit) {
  const words = pySplit(orBlank(family));
  if (words.length && words.every(w => BOARD_WORDS.has(w))) return 'board';
  const wood = words.filter(w => w !== 'post' && w !== 'ft');
  if (wood.length && wood.length < words.length && wood.every(w => BOARD_WORDS.has(w))) return 'board';
  if (pyStrip(orBlank(unit)).toUpperCase() === 'SHEET') return 'sheet';
  return orBlank(family);
}

function memberKind(name, family, stem) {
  const nm = pySplit(orBlank(name).replace(/\|/g, '/')).join(' ');
  if (KEEPS_MODEL.has(stem) && nm) return nm;
  if (stem === 'beam you placed' && /^2x\p{Nd}/u.test(nm)) return 'built-up 2x';
  return pyStrip(orBlank(family));
}

function roleOf(family, unit, stem, name = null, member = null) {
  stem = orBlank(stem);
  stem = own(PURPOSE_ALIASES, stem) ? PURPOSE_ALIASES[stem] : stem;
  if (keepsKind(stem)) {
    let kind;
    if (pyTruthy(member)) kind = pyStrip(pyStr(member).replace(/\|/g, '/'));
    else if (name !== null && name !== undefined) {
      kind = memberKind(name, family, stem);
      if (stem === 'header' && kind === 'df') kind = 'sawn';
    } else kind = pyStrip(orBlank(family));
    return `${ROLE_PREFIX}${stem}|${kind}`;
  }
  if (SHARED_PURPOSES.has(stem)) return `${ROLE_PREFIX}${stem}|${kindClass(family, unit)}`;
  return `${ROLE_PREFIX}${stem}`;
}

/** framing.line_role: what an ENGINE line is FOR, or null. */
export function lineRole(ai) {
  const k = lineKey(ai);
  if (k.startsWith('extra|')) return null;
  const parts = k.split('|');
  if (parts.length < 4) return null;
  return roleOf(nameFamily(parts[0]), parts[2], parts.slice(3).join('|'), parts[0],
    (ai || {}).framing_kind ?? null);
}

/** framing.migrate_role: a stored identity in today's form. */
export function migrateRole(role) {
  const s = orBlank(role);
  if (s.startsWith(OLD_ROLE_PREFIX)) {
    const parts = s.slice(OLD_ROLE_PREFIX.length).split('|');
    if (parts.length >= 3) {
      const r = roleOf(parts[0], parts[1], parts.slice(2).join('|'));
      if (r === OLD_SOLID_HEADER && purposeStem(parts.slice(2).join('|')) !== 'header') {
        return WALL_OWN_HEADER;
      }
      return migrateRole(r);
    }
  }
  if (s === OLD_SOLID_HEADER) return MARKED_SOLID_HEADER;
  if (s.startsWith(ROLE_PREFIX)) {
    const rest = s.slice(ROLE_PREFIX.length);
    const bar = rest.indexOf('|');
    const stem = bar < 0 ? rest : rest.slice(0, bar);
    const kind = bar < 0 ? '' : rest.slice(bar + 1);
    const neu = own(PURPOSE_ALIASES, stem) ? PURPOSE_ALIASES[stem] : null;
    if (neu) {
      if (keepsKind(neu) || SHARED_PURPOSES.has(neu)) {
        return `${ROLE_PREFIX}${neu}|${kind || (ALIAS_DEFAULT_KIND[neu] ?? '')}`;
      }
      return `${ROLE_PREFIX}${neu}`;
    }
  }
  return s;
}

function isOldSolidHeader(role) {
  const s = orBlank(role);
  if (s === OLD_SOLID_HEADER) return true;
  if (s.startsWith(OLD_ROLE_PREFIX)) {
    const parts = s.slice(OLD_ROLE_PREFIX.length).split('|');
    return parts.length >= 3 && purposeStem(parts.slice(2).join('|')) === 'header'
      && roleOf(parts[0], parts[1], parts.slice(2).join('|')) === OLD_SOLID_HEADER;
  }
  return false;
}

/** framing.EXCLUDED_MARK: written in every 'Do not include' list the
 *  desktop saves since its round 10 (3.09). A list without it was saved
 *  before round 9 knew a hanger line of several purposes. */
export const EXCLUDED_MARK = 'rule:parts r10';
/** framing.LINE_OUT_PREFIX: "line:<identity>", leave out WHOLE a line of
 *  several purposes whose own identity this is. */
export const LINE_OUT_PREFIX = 'line:';

/** framing.is_plain_role: an identity of what a line is for -- not the
 *  list's mark and not a whole-line identity. */
export function isPlainRole(r) {
  const s = pyTruthy(r) ? pyStr(r) : '';
  return !!s && s !== EXCLUDED_MARK && !s.startsWith(LINE_OUT_PREFIX);
}

/**
 * framing.roles_of WITHOUT the answers: an old solid-header identity is read
 * as the desktop reads it when it has no answers to go by (the header marked
 * on its opening). Reading it from the answers needs the wall engine. The
 * round-10 mark and a whole-line identity are kept as they are (the inner
 * identity migrated), as there. Never written back: the web keeps a stored
 * list exactly as it was saved.
 */
export function rolesOf(roles) {
  const out = [];
  for (const r of Array.isArray(roles) ? roles : []) {
    if (!pyTruthy(r)) continue;
    const s = pyStr(r);
    let ms;
    if (s === EXCLUDED_MARK) ms = [s];
    else if (s.startsWith(LINE_OUT_PREFIX)) ms = [LINE_OUT_PREFIX + migrateRole(s.slice(LINE_OUT_PREFIX.length))];
    else ms = isOldSolidHeader(r) ? [MARKED_SOLID_HEADER] : [migrateRole(r)];
    for (const m of ms) if (m && !out.includes(m)) out.push(m);
  }
  return out;
}

/** framing.role_words: a role in words for a sentence. */
export function roleWords(role) {
  let s = migrateRole(role);
  if (s.startsWith(ROLE_PREFIX)) s = s.slice(ROLE_PREFIX.length);
  const parts = s.split('|');
  const stem = parts[0];
  let kind = parts.slice(1).join('|');
  kind = own(KIND_WORDS, kind) ? KIND_WORDS[kind] : kind;
  if (kind === 'board' || kind === 'sheet') kind = '';
  else if (kind && kind.split(' ').every(w => BOARD_WORDS.has(w))) kind = kind.toUpperCase();
  if (stem && kind) return `${stem} (${kind})`;
  return stem || kind || s;
}

/**
 * The roles framing.line_adds_of reads a stored key as (WITHOUT the answers,
 * as rolesOf). Used to drop an extra: every stored key that means `role`.
 */
export function addRoleOf(key) {
  if (!pyTruthy(key)) return null;
  return isOldSolidHeader(key) ? MARKED_SOLID_HEADER : migrateRole(key);
}

/** The usable extras of an item: framing.line_adds_of's test of each entry. */
export function lineAddRoles(item) {
  const got = item && item.framing_line_adds;
  const out = new Set();
  if (!got || typeof got !== 'object' || Array.isArray(got)) return out;
  for (const [k, a] of Object.entries(got)) {
    if (!k || !a || typeof a !== 'object' || Array.isArray(a)) continue;
    const n = Number(a.n || 0);
    if (!Number.isFinite(n) || n <= 0) continue;
    const r = addRoleOf(k);
    if (r) out.add(r);
  }
  return out;
}

/** framing._num_words */
export function numWords(x) {
  x = Number(x || 0);
  if (Math.abs(x - pyRoundInt(x)) < 1e-9) return pyFixed(x, 0, true);
  return pyFixed(x, 2, true).replace(/0+$/, '').replace(/\.$/, '');
}

/** framing.extra_words: '2 extra' or '10%'. */
export function extraWords(add) {
  const a = add || {};
  const n = Number(a.n || 0);
  if (a.mode === 'pct') return `${numWords(n)}%`;
  return `${numWords(n)} extra`;
}

// ── an applied (frozen) list ─────────────────────────────────────────────

export const APPLIED_KEY = 'framing_applied';

/** framing.is_applied */
export function isApplied(item) {
  const v = item && item[APPLIED_KEY];
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

// ── counted nails and screws ─────────────────────────────────────────────

/** The box size of a line that is a COUNT of nails or screws, else 0
 *  (desktop _counted_box_of; framing.is_counted_line is the same test). */
export function countedBoxOf(ai) {
  if (!ai || typeof ai !== 'object') return 0;
  const raw = ai.box_of;
  const per = pyTruthy(raw) ? Number(raw) : 0;
  if (!Number.isFinite(per)) return 0;
  return per > 0 && pyStrip(orBlank(ai.unit)).toUpperCase() === 'EA' ? per : 0;
}

/** framing.ceil_int: round UP, forgiving float dust. */
export function ceilInt(x) {
  x = Number(x);
  const n = pyRoundInt(x);
  if (Math.abs(x - n) < 1e-6) return n;
  return Math.ceil(x);
}

// ── the job's boxes (desktop 3.10: framing.pool_boxes) ───────────────────
//
// His answers 2026-12-03: lines of different NAMES share the job's boxes
// only when they are one nail, in one box size, at one box price to the
// cent (or with no price on any of their lines), and -- decided ONCE over
// the whole job (pool_plan) -- one cost type. Against 3.09 the job's boxes
// and their money can only go down or stay. Every function here is a port
// of the framing.py / pdf_fast_viewer.py function of the same name, and
// tests/framing-lines.mjs runs both over the desktop's own 6,000 random
// jobs.

/**
 * Python's sum() of floats (3.12 and later): the first one added to the
 * int 0 plainly, every later one with the bits it loses carried
 * (Neumaier) and added back at the end. A running `+` can end a bit away.
 */
export function pyFloatSum(values) {
  let hi = 0;
  let lo = 0;
  let first = true;
  for (const v of values) {
    const x = Number(v);
    if (first) { hi += x; first = false; continue; }
    const t = hi + x;
    if (Math.abs(hi) >= Math.abs(x)) lo += (hi - t) + x;
    else lo += (x - t) + hi;
    hi = t;
  }
  return lo && Number.isFinite(lo) ? hi + lo : hi;
}

/** Python float(v) of a value that may be anything, or undefined where
 *  float() would raise (a 'nan' text is NaN, as there). */
function pyFloatOr(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v !== 'string') return undefined;
  const n = pyFloat(v);
  if (Number.isNaN(n) && !/^[+-]?nan$/i.test(pyStrip(v))) return undefined;
  return n;
}

/** float(x or 0.0), or undefined where float() would raise. */
export const pyFloat0 = v => pyFloatOr(pyTruthy(v) ? v : 0);

/** " ".join(str(s or "").split()).lower() */
const lowName = s => pySplit(orBlank(s)).join(' ').toLowerCase();

/** framing.nail_identity: what nail or screw a line buys, whatever he
 *  named it -- 'code:GN16D', else 'name:<the engine's name>'. */
export function nailIdentity(ai) {
  if (!ai || typeof ai !== 'object' || Array.isArray(ai)) return '';
  const parts = lineKey(ai).split('|');
  const code = parts.length > 1 ? pyStrip(parts[1]) : '';
  if (code && code.toLowerCase() !== 'none') return `code:${code.toUpperCase()}`;
  return `name:${pySplit(parts[0]).join(' ').toLowerCase()}`;
}

/** framing.QTY_FROM_COUNT_KEY: on a box line whose typed boxes came back
 *  from the count he typed over its counted line when he unticked 'Count
 *  nails and screws' (desktop 3.10): {"count", "boxes"[, "per_unit",
 *  "value"]}. The iPad never makes it; it keeps it as saved, and drops it
 *  when he types over the line (assemblies.mergeEdit). */
export const QTY_FROM_COUNT_KEY = 'box_qty_from_count';

/** framing.box_price_cents: 4500 for $45.00, or null (no price, or not a
 *  whole number of cents). */
export function boxPriceCents(bp) {
  const f = pyFloat0(bp);
  if (f === undefined || !(f > 0 && f < 1e12)) return null;
  const c = pyRoundInt(f * 100);
  return Math.abs(f * 100 - c) < 1e-6 ? c : null;
}

/**
 * THE cost type rule (the estimator's decision of 2026-12-05): an item or a
 * line is LABOR when its cost_type is 'labor' in any capitalization, spaces
 * around it trimmed ('Labor', ' LABOR '); everything else -- blank, missing,
 * 'material', anything else a file holds -- is MATERIAL. Every web reader of
 * cost_type asks this one function (reports, exports, the box pool, the Items
 * list, the forms), so one item is never LABOR on one screen and MATERIAL on
 * another. A READER only: what the web writes is never rewritten by it.
 *
 * (The desktop 3.10 reads 'labor' alone and leaves any other text out of
 * both report sections; the desktop 3.11 follows this rule.)
 */
export function isLaborCost(v) {
  return typeof v === 'string' && pyStrip(v).toLowerCase() === 'labor';
}

/** An entry's cost type as the job's boxes keep lines apart by it: 'labor'
 *  or 'material', by the one rule (isLaborCost). */
function poolCtype(e) {
  return isLaborCost(e.length > 6 ? e[6] : null) ? 'labor' : 'material';
}

const atomKey = (low, per) => `${low}\x00${per}`;

/** framing._pool_atoms: step 1, lines of one NAME and box size, as 3.09. */
function poolAtoms(entries) {
  const atoms = [];
  const index = new Map();
  for (const e of entries || []) {
    if (!Array.isArray(e) || e.length < 3) continue;
    const nail = e.length > 3 ? e[3] : null;
    const bp = pyFloat0(e.length > 4 ? e[4] : 0);
    const own = pyFloat0(e.length > 5 ? e[5] : 0);
    const per = pyFloat0(e[1]);
    const count = pyFloat0(e[2]);
    if (bp === undefined || own === undefined || per === undefined || count === undefined) continue;
    if (per <= 0) continue;
    const shown = pyStrip(orBlank(e[0]));
    const low = pySplit(shown).join(' ').toLowerCase();
    const k = atomKey(low, per);
    let a = index.get(k);
    if (!a) {
      a = { name: shown, names: [], low, per_box: per, count: 0, boxes: 0, lines: 0, nails: [],
        price: 0, prices: [], money: 0, share: 0, unpriced: 0, cents: new Set(), ctypes: [],
        _w: 0, _c: 0 };
      index.set(k, a);
      atoms.push(a);
    }
    if (shown && !a.names.length) a.names.push(shown);
    const nl = orBlank(nail);
    if (!a.nails.includes(nl)) a.nails.push(nl);
    const ct = poolCtype(e);
    if (!a.ctypes.includes(ct)) a.ctypes.push(ct);
    a.count += count;
    a.lines += 1;
    a.share += own;
    if (bp > 0) {
      if (a.prices.every(x => Math.abs(bp - x) > 0.005)) a.prices.push(bp);
      a._w += bp * count;
      a._c += count;
      if (!a.price) a.price = bp;
      a.cents.add(boxPriceCents(bp));
    } else {
      a.unpriced += 1;
    }
  }
  for (const a of atoms) {
    a.boxes = a.count > 0 ? ceilInt(a.count / a.per_box) : 0;
    if (a.prices.length > 1 && a._c > 0) a.price = pyRound(a._w / a._c, 2);
    a.money = pyRound(a.boxes * a.price, 2);
  }
  return atoms;
}

/** framing._atom_alone: why a product keeps its own boxes ([] for none). */
function atomAlone(a, withCtype) {
  const why = [];
  if (a.nails.length !== 1 || !a.nails[0]) why.push(['nails']);
  if (a.prices.length > 1) why.push(['mixed', [...a.prices]]);
  else if (a.cents.has(null)) why.push(['cents', a.prices.length ? a.prices[0] : a.price]);
  if (withCtype && a.ctypes.length > 1) why.push(['ctype', [...a.ctypes]]);
  return why;
}

const firstOf = set => set.values().next().value;

/**
 * framing.pool_plan: which products may share boxes with other names of
 * their nail, decided ONCE over every counted line of the job. A Map
 * (lower-case name + box size) -> {key: [nail, box size, cents or
 * 'unpriced', cost type] or null, why, prices, ctypes}.
 */
export function poolPlan(entries) {
  const plan = new Map();
  for (const a of poolAtoms(entries)) {
    const why = atomAlone(a, true);
    let key = null;
    if (!why.length) {
      const cents = a.cents.size ? firstOf(a.cents) : 'unpriced';
      key = [a.nails[0], a.per_box, cents, a.ctypes[0]];
    }
    plan.set(atomKey(a.low, a.per_box), { key, why, prices: [...a.prices], ctypes: [...a.ctypes] });
  }
  return plan;
}

/**
 * framing.pool_boxes: the job's boxes, and their money -- entries [name,
 * box size, count, nail, box price, the line's own money, cost type] ->
 * one record per product (first-seen order): name, names, key, nail,
 * ctype, older_key, per_box, count, boxes, lines, price, prices, money,
 * share, unpriced, atoms, why, apart. `plan`: poolPlan over every counted
 * line of the job (null: decided over `entries` alone).
 */
export function poolBoxes(entries, plan = null) {
  const atoms = poolAtoms(entries);
  const groups = [];
  const gindex = new Map();
  atoms.forEach((a, i) => {
    const nail = a.nails.length === 1 ? a.nails[0] : '';
    a.nail = nail;
    a.ctype = a.ctypes.length === 1 ? a.ctypes[0] : '';
    let why = atomAlone(a, plan !== null);
    let jk = null;
    if (plan !== null) {
      const pr = plan.get(atomKey(a.low, a.per_box));
      if (pr === undefined) {
        // a line the job's plan has not seen: kept alone, as 3.09 boxed it
        if (!why.length) why = [['unseen']];
      } else {
        jk = pr.key ?? null;
        for (const w of pr.why || []) {
          if (why.every(x => w[0] !== x[0])) why.push([...w, 'job']);
        }
      }
    }
    a.why = why;
    a._jk = jk;
    let mk;
    if (why.length) mk = ['alone', i];
    else if (!a.cents.size) mk = [nail, a.per_box, 'unpriced', jk];
    else mk = [nail, a.per_box, firstOf(a.cents), jk];
    a._mk = mk;
    const gk = JSON.stringify(mk);
    let g = gindex.get(gk);
    if (!g) {
      g = [];
      gindex.set(gk, g);
      groups.push(g);
    }
    g.push(a);
  });
  const out = [];
  for (const g of groups) {
    const first = g[0];
    const mk = first._mk;
    const names = [];
    const namesK = new Set();
    for (const a of g) {
      for (const x of a.names) {
        const kx = pySplit(x).join(' ').toLowerCase();
        if (!namesK.has(kx)) {
          namesK.add(kx);
          names.push(x);
        }
      }
    }
    const nail = first.nail;
    const r = {
      name: first.name, names, nail, ctype: first.ctype,
      key: mk[0] !== 'alone'
        ? `nail:${mk[0]}|${pyStrFloat(mk[1])}|${mk[2]}${mk[3] ? `|${mk[3][3]}` : ''}`
        : `name:${first.low}`,
      older_key: nail || `name:${first.low}`,
      per_box: first.per_box,
      count: pyFloatSum(g.map(a => a.count)),
      lines: g.reduce((n, a) => n + a.lines, 0),
      share: pyFloatSum(g.map(a => a.share)),
      unpriced: g.reduce((n, a) => n + a.unpriced, 0),
      why: [...first.why],
      _jk: first._jk,
      atoms: g.map(a => ({ name: a.name, names: [...a.names], per_box: a.per_box, count: a.count,
        lines: a.lines, boxes: a.boxes, price: a.price, prices: [...a.prices], money: a.money })),
      apart: [],
    };
    if (g.length === 1) {
      Object.assign(r, { boxes: first.boxes, price: first.price, prices: [...first.prices],
        money: first.money });
    } else {
      r.boxes = r.count > 0 ? ceilInt(r.count / r.per_box) : 0;
      r.price = mk[2] !== 'unpriced' ? mk[2] / 100 : 0;
      r.prices = r.price > 0 ? [r.price] : [];
      r.money = pyRound(r.boxes * r.price, 2);
    }
    out.push(r);
  }
  // ...and what keeps two products of one nail apart: said by the reports
  const r2 = ps => ps.map(p => pyRound(p, 2));
  // (the records of each nail, in order, and each one's prices to the cent
  // said once: the same pairs as every record against every other, without
  // the n x n pass over records of other nails)
  const ofNail = new Map();
  const cents2 = new Map();
  for (const r of out) {
    if (!r.nail) continue;
    if (!ofNail.has(r.nail)) ofNail.set(r.nail, []);
    ofNail.get(r.nail).push(r);
  }
  const said2 = r => {
    let v = cents2.get(r);
    if (v === undefined) { v = JSON.stringify(r2(r.prices)); cents2.set(r, v); }
    return v;
  };
  for (const r of out) {
    if (!r.nail) continue;
    for (const o of ofNail.get(r.nail)) {
      if (o === r || Math.abs(o.per_box - r.per_box) > 1e-9) continue;
      let pair = '';
      if (!r.why.length && !o.why.length) {
        const rk = r._jk;
        const ok = o._jk;
        const here = said2(r) !== said2(o);
        if (r.ctype !== o.ctype || (rk && ok && rk[3] !== ok[3])) pair = 'ctype';
        else if (here && (!r.prices.length) !== (!o.prices.length)) pair = 'unpriced';
        else if (here) pair = 'price';
        else if (rk && ok && ((rk[2] === 'unpriced') !== (ok[2] === 'unpriced'))) pair = 'unpriced_job';
        else pair = 'price_job';
      }
      r.apart.push({ names: o.names.length ? [...o.names] : [o.name], price: o.price,
        prices: [...o.prices], unpriced_only: !o.prices.length, ctype: o.ctype,
        why: [...o.why], pair });
    }
  }
  for (const r of out) delete r._jk;
  return out;
}

/** The desktop's _count_words: 6,412 (or 6,412.50). */
export function countWords(n) {
  n = Number(n || 0);
  if (Math.abs(n - pyRoundInt(n)) < 1e-9) return pyIntStr(pyRoundInt(n), true);
  return pyFixed(n, 2, true);
}

// ── the price of ONE BOX on a counted line (desktop 3.09) ────────────────
//
// His decision 2026-12-01: a counted nail or screw line is priced by the
// box. The line still STORES its price per nail (box price / box size), so
// its count x its price is the item's share of a box -- in 3.08, here and
// on the desktop alike, the item's money is unchanged. What changes is the
// job's box lines: they charge WHOLE boxes at the box price, and say why
// that is more than the items' shares add up to.

/** Python float(v) of a stored value, or NaN where float() would raise. */
function pyFloat(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v !== 'string') return NaN;
  const s = pyStrip(v).replace(/_/g, '');
  if (/^[+-]?(inf|infinity)$/i.test(s)) return s.startsWith('-') ? -Infinity : Infinity;
  if (/^[+-]?nan$/i.test(s)) return NaN;
  // (\d+(\.\d*)? and not \d+\.?\d*: the same numbers, but a long run of
  // digits that is not one is refused in one pass, not tried at every split)
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i.test(s)) return NaN;
  return Number(s);
}

/** The price of ONE BOX on a counted nail or screw line, else 0 (desktop
 *  _counted_box_price): the stored per-nail price x the box size. */
export function countedBoxPrice(ai) {
  const per = countedBoxOf(ai);
  if (!per) return 0;
  const uc = pyFloat(ai.unit_cost || 0);
  if (Number.isNaN(uc)) return 0;
  return uc > 0 ? pyRound(uc * per, 6) : 0;
}

/** The desktop's _box_price_words: '$45.00 per box of 5,000'. */
export function boxPriceWords(price, per) {
  return `$${pyFixed(Number(price || 0), 2, true)} per box of ${countWords(per)}`;
}

/** A product's name as the job's boxes key it: " ".join(name.split()).lower(). */
export function boxProductKey(name) {
  return pySplit(orBlank(name)).join(' ').toLowerCase();
}

/** The desktop's shelf of box sizes (framing.BOX), by catalog code. */
export const SHELF_BOX = Object.freeze({
  GN16D: 2500, GN8D: 5000, PPN112: 3000, N10: 550,
  S16D25: 1375, S16DG: 1125, SDS25212: 100, SDWS22312: 50,
  SDWS22500: 50, DECK212: 450, DECK3: 300, HFCLIP: 90,
  CDSCRW: 350, CRN114: 7200,
});

const CAT_BOX_SIZE_RES = [/(\d[\d,]*)\s*-?\s*ct\b/i, /\bbox\s*\/\s*(\d[\d,]*)/i,
  /\bbox of (\d[\d,]*)/i, /(\d[\d,]*)\s*-?\s*pack\b/i, /\((\d[\d,]*)\)/];

/** How many pieces are in one box of a catalog row (desktop
 *  _catalog_box_size): the shelf's size for its code, else what its name
 *  says ("5000ct", "box/250", "(1,000)"), else 0 (not known). */
export function catalogBoxSize(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return 0;
  const code = pyStrip(pyTruthy(row.code) ? pyStr(row.code) : '');
  if (code && Object.prototype.hasOwnProperty.call(SHELF_BOX, code)) return SHELF_BOX[code];
  const nm = pyTruthy(row.name) ? pyStr(row.name) : '';
  for (const rx of CAT_BOX_SIZE_RES) {
    const mt = rx.exec(nm);
    if (mt) {
      const n = Number(mt[1].replace(/,/g, ''));
      if (Number.isFinite(n) && n > 0) return n;
    }
  }
  return 0;
}

/** framing._pool_rows: the reports' counted lines [name, box size, count,
 *  box price, the line's own money, nail, cost type] in pool_boxes' shape. */
export function poolRows(counted) {
  return (counted || []).map(x0 => {
    const x = [...x0];
    while (x.length < 7) x.push(null);
    return [x[0], x[1], x[2], x[5], x[3], x[4], x[6]];
  });
}

/** The desktop's _job_pool_plan: which names of one nail may share their
 *  boxes, decided ONCE over the job's counted lines (reports' shape). */
export function jobPoolPlan(counted) {
  try {
    return poolPlan(poolRows(counted));
  } catch {
    return null;
  }
}

/**
 * THE job's boxes and their money (the desktop's _job_box_money): the one
 * function every reader that boxes the job's counted nails and screws goes
 * through -- the Quantity Summary, the Estimate / Material Takeoff totals
 * and their sentence, the Material List's nails band, the workbook.
 * counted: [name, box size, count, box price, the line's own money, nail,
 * cost type]; plan: jobPoolPlan over the WHOLE job (null: decided over
 * `counted` alone). One record per product (poolBoxes).
 */
export function jobBoxMoney(counted, plan = null) {
  return poolBoxes(poolRows(counted), plan);
}

/** The desktop's _pool_key: the key a line is pooled under -- its nail,
 *  else 'name:' and its name. */
export function poolKey(name, nail) {
  return nail ? pyStr(nail) : `name:${lowName(name)}`;
}

const $2 = v => `$${pyFixed(Number(v), 2, true)}`;

/** The desktop's _pooled_names_words: '' for a product of one name; else
 *  'one nail under 2 names at one box price, boxed together ("A" and "B")'. */
export function pooledNamesWords(r) {
  const names = ((r || {}).names || []).map(x => pyStr(x));
  if (names.length < 2) return '';
  const shown = names.slice(0, 4).map(x => `“${x}”`)
    .concat(names.length > 4 ? [`${names.length - 4} more`] : []);
  const priced = Number((r || {}).price || 0) > 0;
  return `one nail under ${names.length} names${priced ? ' at one box price' : ' with no price'}`
    + `, boxed together (${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]})`;
}

/** The desktop's _box_money_said: '$45.00', or every digit of a price that
 *  is not a whole number of cents ('$14.9625'). */
export function boxMoneySaid(p) {
  p = Number(p || 0);
  const c = pyRoundInt(p * 100);
  if (Math.abs(p * 100 - c) < 1e-6) return $2(p);
  const s = pyFixed(p, 6, true).replace(/0+$/, '');
  const tail = s.split('.').pop();
  return `$${tail.length >= 2 ? s : pyFixed(p, 2, true)}`;
}

/** The desktop's _box_price_said: '$45.00 a box', 'no price', or '$45.00
 *  and $60.00 a box on its own lines'. */
export function boxPriceSaid(r) {
  const prices = ((r || {}).prices || []).map(Number);
  if (!prices.length) return 'no price';
  if (prices.length === 1) return `${boxMoneySaid(prices[0])} a box`;
  return prices.slice(0, 3).map(boxMoneySaid).join(' and ')
    + (prices.length > 3 ? ' and more' : '') + ' a box on its own lines';
}

/** The desktop's _alone_reasons: a product's reasons for its own boxes. */
function aloneReasons(name, why) {
  const out = [];
  for (const w of why || []) {
    const code = w[0];
    const job = w[w.length - 1] === 'job' ? ' on the job' : '';
    if (code === 'mixed') {
      const prices = (w.length > 1 && Array.isArray(w[1]) ? w[1] : []).map(Number);
      out.push(`the lines of “${name}” carry more than one box price${job}`
        + (prices.length ? ` (${prices.slice(0, 3).map(boxMoneySaid).join(' and ')}`
          + `${prices.length > 3 ? ' and more' : ''})` : ''));
    } else if (code === 'cents') {
      const p = w.length > 1 && typeof w[1] !== 'string' ? Number(w[1] || 0) : 0;
      out.push(`the box price of “${name}”${p > 0 ? `, ${boxMoneySaid(p)},` : ''}`
        + ` is not a whole number of cents${job}`);
    } else if (code === 'ctype') {
      out.push(`the lines of “${name}” are both labor and material${job}`);
    } else if (code === 'nails') {
      out.push(`the lines of “${name}” are not one nail${job}`);
    } else if (code === 'unseen') {
      out.push(`“${name}” is not on the job's counted lines`);
    }
  }
  return out;
}

/** The desktop's _why_phrases: aloneReasons over several products, each
 *  phrase once, the prices that are not whole cents said together. */
function whyPhrases(named) {
  let out = [];
  const outK = new Set();
  const cents = [];
  const centsK = new Set();
  for (const [name, why] of named) {
    for (const w of why || []) {
      if (w[0] === 'cents') {
        const p = w.length > 1 && typeof w[1] !== 'string' ? Number(w[1] || 0) : 0;
        const job = w[w.length - 1] === 'job';
        if (!centsK.has(name)) { centsK.add(name); cents.push([name, p, job]); }
        continue;
      }
      for (const ph of aloneReasons(name, [w])) if (!outK.has(ph)) { outK.add(ph); out.push(ph); }
    }
  }
  if (cents.length === 1) {
    out = aloneReasons(cents[0][0], [['cents', cents[0][1], ...(cents[0][2] ? ['job'] : [])]]).concat(out);
  } else if (cents.length) {
    const names = cents.map(([n]) => `“${n}”`);
    const ps = [];
    const psK = new Set();
    for (const [, p] of cents) {
      if (!(p > 0)) continue;
      const w = boxMoneySaid(p);
      if (!psK.has(w)) { psK.add(w); ps.push(w); }
    }
    out = [`the box prices of ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
      + (ps.length ? `, ${ps.join(' and ')},` : '')
      + ' are not a whole number of cents'
      + (cents.every(([, , j]) => j) ? ' on the job' : '')].concat(out);
  }
  return out;
}

/** The desktop's _pair_reason: what tells two products of one nail apart. */
function pairReason(aName, a, bName, b, pair) {
  if (pair === 'ctype') {
    return `“${aName}” is ${pyTruthy(a.ctype) ? pyStr(a.ctype) : 'material'} and `
      + `“${bName}” is ${pyTruthy(b.ctype) ? pyStr(b.ctype) : 'material'}`;
  }
  if (pair === 'unpriced') return 'one of them has no price';
  if (pair === 'unpriced_job') return 'one of them has no price on the job';
  if (pair === 'price_job') return 'priced differently on the job';
  return 'priced differently';
}

/** The desktop's _apart_words: '' or 'not boxed with "X" ($60.00 a box):
 *  the same nail, priced differently' (or the real reason). */
export function apartWords(r) {
  const ap = (r || {}).apart || [];
  if (!ap.length) return '';
  const first = o => ((o.names && o.names.length) ? o.names : ['?'])[0];
  const bits = ap.slice(0, 3).map(o => `“${first(o)}” (${boxPriceSaid(o)})`);
  if (ap.length > 3) bits.push(`${ap.length - 3} more`);
  const head = `not boxed with ${bits.length > 1
    ? `${bits.slice(0, -1).join(', ')} and ${bits[bits.length - 1]}` : bits[0]}`;
  const me = ((r.names && r.names.length) ? r.names : [pyTruthy(r.name) ? r.name : '?'])[0];
  const why = whyPhrases([[me, r.why]].concat(ap.map(o => [first(o), o.why])));
  const pairs = [];
  const pairsK = new Set();
  for (const o of ap) {
    if (o.pair) {
      const p = pairReason(me, r, first(o), o, o.pair);
      if (!pairsK.has(p)) { pairsK.add(p); pairs.push(p); }
    }
  }
  if (!why.length && pairs.length === 1 && pairs[0] === 'priced differently') {
    return `${head}: the same nail, priced differently`;
  }
  return `${head}: the same nail, but ${why.concat(pairs).join('; ')}`;
}

/** The desktop's _apart_sentences: one sentence per nail whose lines are
 *  boxed apart ('' for none). */
export function apartSentences(recs) {
  const seen = new Set();
  const out = [];
  const PAIR_SAID = { price: 'are priced differently', price_job: 'are priced differently on the job',
    unpriced_job: 'are not both priced on the job' };
  const SHORT = 'are priced differently';
  // (the records of each nail, in order: `same` without a pass over all)
  const ofNail = new Map();
  for (const x of recs || []) {
    if (!ofNail.has(x.nail)) ofNail.set(x.nail, []);
    ofNail.get(x.nail).push(x);
  }
  // x's FIRST apart record naming each name -- what find() over x.apart
  // answers for (x, y) -- built once per record, not once per pair
  const naming = new Map();
  const firstNaming = x => {
    let m = naming.get(x);
    if (!m) {
      m = new Map();
      for (const o2 of x.apart || []) {
        for (const nm of o2.names || []) if (!m.has(nm)) m.set(nm, o2);
      }
      naming.set(x, m);
    }
    return m;
  };
  const pairOf = (x, y) => (x.name !== y.name ? firstNaming(x).get(y.name) : undefined);
  const said = (x, y, o) => (o.pair === 'ctype' ? pairReason(x.name, x, y.name, y, o.pair)
    : `“${x.name}” and “${y.name}” ${PAIR_SAID[o.pair] || 'are not both priced'}`);
  for (const r of recs || []) {
    if (!(r.apart && r.apart.length) || !r.nail) continue;
    const k = JSON.stringify([r.nail, Number(r.per_box)]);
    if (seen.has(k)) continue;
    seen.add(k);
    const same = ofNail.get(r.nail).filter(x => Math.abs(Number(x.per_box) - Number(r.per_box)) < 1e-9);
    const bits = same.slice(0, 4).map(x => `“${x.name}” (${boxPriceSaid(x)})`);
    if (same.length > 4) bits.push(`${same.length - 4} more`);
    const why = whyPhrases(same.map(x => [x.name, x.why]));
    const clean = same.filter(x => !(x.why && x.why.length));
    const list = `${bits.slice(0, -1).join(', ')} and ${bits[bits.length - 1]}`;
    // One nail priced differently and nothing else: the short sentence,
    // which names no pair -- decided without saying every pair (a 'price'
    // pair always ends 'are priced differently'; any other is said to see).
    let short = !why.length;
    for (let i = 0; short && i < clean.length; i++) {
      const x = clean[i];
      for (let j = i + 1; j < clean.length; j++) {
        const y = clean[j];
        const o = pairOf(x, y);
        if (!o || !o.pair || o.pair === 'price') continue;
        if (!said(x, y, o).endsWith(SHORT)) { short = false; break; }
      }
    }
    if (short) {
      out.push(`${list} are one nail priced differently, so each buys its own boxes.`);
      continue;
    }
    const pairs = [];
    const pairsK = new Set();
    clean.forEach((x, i) => {
      for (let j = i + 1; j < clean.length; j++) {
        const y = clean[j];
        const o = pairOf(x, y);
        if (!o || !o.pair) continue;
        const p = said(x, y, o);
        if (!pairsK.has(p)) { pairsK.add(p); pairs.push(p); }
      }
    });
    out.push(`${list} are one nail, but ${why.concat(pairs).join('; ')}, so each buys its own boxes.`);
  }
  return out.join(' ');
}

/**
 * The desktop's _job_box_said: one plain sentence for a total that charges
 * the job's whole boxes while the items above it carry their share -- why
 * the two differ. `away`: the part of the items' share sitting under items
 * of another section (`awayName`, 'LABOR'), charged here instead. `older`:
 * {poolKey(name, nail): boxes} that items not counting their nails buy on
 * their own box lines on the same report. `credit`: what the counted lines
 * among them priced below zero carry -- a box has no price below zero, so
 * the boxes leave it out; said apart, not netted into what the lines carry
 * of the boxes' money (desktop 3.11 review, second pass: beside a priced
 * 16d box an 8d line of $-9.00 read "the items' own lines carry $0.00 of
 * it"). '' when no money.
 */
export function jobBoxSaid(recs, away = 0, awayName = '', older = null, credit = 0) {
  const money = pyFloatSum(recs.map(r => r.money));
  let share = pyFloatSum(recs.map(r => r.share));
  if (money <= 0) {
    // The only counted lines here are priced below zero (desktop 3.11
    // review: a credit shows in the subtotals now). A box has no price below
    // zero, so the total buys their boxes at no price and their own money is
    // in no total: said, so the subtotals that carry it are not read as a
    // mistake.
    if (pyRound(share, 2) < 0) {
      return 'Nails and screws: the counted nails and screws on this report are '
        + `priced below zero, ${$2(share)} on their own lines. A box of nails `
        + 'or screws has no price below zero, so this total buys their boxes '
        + `at no price and leaves that ${$2(share)} out.`;
    }
    return '';
  }
  const cr = Math.min(0, Number(credit) || 0);
  if (cr) share -= cr;   // what the lines priced above zero carry
  const boxes = recs.reduce((s, r) => s + (r.money > 0 ? r.boxes : 0), 0);
  let s = `Nails and screws: ${pyG(boxes)} box${boxes !== 1 ? 'es' : ''} for the counted `
    + `nails and screws on this report, ${$2(money)} at the box price. The items' `
    + `own lines carry ${$2(share)} of it`;
  if (away > 0.004 && awayName) {
    s += ` (${$2(away)} of it under ${awayName} items, charged here and not `
      + `in the ${awayName} total)`;
  }
  s += ", each its own count's share of a box";
  const rest = pyRound(money - share, 2);
  if (rest > 0.004) {
    s += `; the other ${$2(rest)} is the part of the last box no item on this `
      + 'report uses'
      + (recs.some(r => r.unpriced) ? ' and the nails on lines with no price' : '');
  }
  s += '.';
  if (pyRound(cr, 2) < 0) {
    s += ` The counted nails and screws priced below zero carry ${$2(cr)} on `
      + 'their own lines. A box of nails or screws has no price below zero, so '
      + `this total leaves that ${$2(cr)} out.`;
  }
  // each nail once: two products of one nail priced differently are one nail
  let more = 0;
  const seenK = new Set();
  const o = older || {};
  for (const r of recs) {
    const k = r.older_key || poolKey(r.name, null);
    if (seenK.has(k)) continue;
    seenK.add(k);
    more += Number((Object.prototype.hasOwnProperty.call(o, k) ? o[k] : 0) || 0);
  }
  if (more > 0) {
    s += ` Items that do not count their nails buy ${countWords(more)} more `
      + `box${Math.abs(more - 1) > 1e-9 ? 'es' : ''} of these on their own box lines, `
      + 'in their own money.';
  }
  for (const r of recs) {
    const w = pooledNamesWords(r);
    if (w && r.money > 0) s += ` ${r.name} is ${w}.`;
  }
  for (const r of recs.filter(x => x.prices.length > 1)) {
    s += ` ${r.name}: box prices differ on its lines (`
      + r.prices.map($2).join(', ')
      + `), so its boxes are charged at their average by count, ${$2(r.price)}.`;
  }
  const ap = apartSentences(recs);
  if (ap) s += ` ${ap}`;
  return s;
}

// ── a floor drawn as several rooms ───────────────────────────────────────

export const FLOOR_EDITS_KEY = '_floor_edits';
export const PICTURE_NOTES_KEY = '_picture_notes';
export const FLOOR_ROOM_KEY = 'room';

function newRoomId() {
  let h = '';
  const c = globalThis.crypto;
  if (c && typeof c.getRandomValues === 'function') {
    const b = new Uint8Array(4);
    c.getRandomValues(b);
    for (const x of b) h += x.toString(16).padStart(2, '0');
  } else {
    for (let i = 0; i < 8; i++) h += Math.floor(Math.random() * 16).toString(16);
  }
  return `r${h}`;
}

/**
 * The desktop's _pin_floor_room_edits: the MAIN shape of a floor drawn as
 * several shapes stops carrying the item. The pieces he placed and the
 * notes he wrote that name no room are that shape's own, so they are named
 * after it now and stay with it -- they do not move onto the shape that
 * carries the item next. A new params object (and framing object), so an
 * undo snapshot never shares the one it replaces. Returns true when it
 * named anything.
 */
export function pinFloorRoomEdits(master, doomed, makeId = newRoomId) {
  if (!master || typeof master !== 'object' || !doomed || typeof doomed !== 'object') return false;
  const fr = master.framing;
  if (!fr || typeof fr !== 'object' || Array.isArray(fr) || fr.assembly !== 'floor') return false;
  const params = (pyTruthy(fr.params) ? fr.params : null) || {};
  const rk = FLOOR_ROOM_KEY;
  const isDict = e => !!e && typeof e === 'object' && !Array.isArray(e);
  const unnamed = v => Array.isArray(v) && v.some(e => isDict(e) && !pyTruthy(e[rk]));
  const keys = [FLOOR_EDITS_KEY, PICTURE_NOTES_KEY].filter(k => unnamed(params[k]));
  if (!keys.length) return false;
  let rid = doomed.floor_room;
  if (!pyTruthy(rid)) {
    rid = makeId();
    doomed.floor_room = rid;
  }
  const next = { ...params };
  for (const k of keys) {
    next[k] = params[k].map(e => (isDict(e) && !pyTruthy(e[rk]) ? { ...e, [rk]: rid } : e));
  }
  master.framing = { ...fr, params: next };
  return true;
}

// ── what a change here does NOT do to a framed item ──────────────────────

const APPLY_NOUN = { floor: 'Floor', wall: 'Wall', deck: 'Deck', roof: 'Roof', ceiling: 'Ceiling' };

/** desktop GLPageWidget._applied_name: 'Floor Kitchen', the word once. */
export function framedName(m) {
  const fr = (m && m.framing) || {};
  const word = APPLY_NOUN[fr.assembly] || 'Item';
  const name = String((m && (m.name || m.label)) || '').trim();
  if (!name) return word;
  if (name.toLowerCase().startsWith(word.toLowerCase())) return name;
  return `${word} ${name}`;
}

/** Whether an item's lines were worked out by the desktop's framing engine. */
export function isFramed(m) {
  const fr = m && m.framing;
  if (!fr || typeof fr !== 'object' || Array.isArray(fr) || !fr.assembly) return false;
  return isApplied(m) || (m.associated_items || []).some(ai => ai && ai.framing_gen);
}

/**
 * The sentence for a framed item whose shape this app just changed or took
 * away (`m`: its main shape as it is now). This app has no framing engine,
 * so its lumber and hardware did not follow: an applied list never does
 * (the desktop's own words); an item that has a group_id is worked out
 * again by the desktop when it opens the job; and a true single shape only
 * when he opens its Framing there. '' for an item that is not framed.
 *
 * Decided by the group_id, NOT by how many shapes are left: the desktop's
 * _resync_group_totals re-frames every master that has a group_id on open
 * (_sync_group -> recompute_framing), and it never clears one, so a floor
 * cut down here to its one last shape is still re-framed there.
 */
export function framedChangeWords(m) {
  if (!isFramed(m)) return '';
  const who = framedName(m);
  if (isApplied(m)) return `${who} is applied — its materials were not changed.`;
  return m.group_id && !m.group_child
    ? `${who}: its framing materials were not changed here (this app has no framing engine); `
      + 'the desktop works them out again when it opens the job.'
    : `${who}: its framing materials were not changed here (this app has no framing engine); `
      + 'open its Framing on the desktop to work them out for the new shape.';
}
