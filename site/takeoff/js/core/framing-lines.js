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
const WS_EDGE = new RegExp(`^[${PY_WS}]+|[${PY_WS}]+$`, 'gu');

/** str.split() with no argument. */
function pySplit(s) {
  return String(s).split(WS_RUN).filter(Boolean);
}

/** str.strip() with no argument. */
function pyStrip(s) {
  return String(s).replace(WS_EDGE, '');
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

/** framing.pool_boxes: entries [name, box size, count] -> one record per
 *  product (name + box size), first-seen order. */
export function poolBoxes(entries) {
  const out = [];
  const index = new Map();
  for (const [name, per0, count0] of entries || []) {
    const per = Number(per0 || 0);
    const count = Number(count0 || 0);
    if (!Number.isFinite(per) || !Number.isFinite(count) || per <= 0) continue;
    const k = `${pySplit(orBlank(name)).join(' ').toLowerCase()}\x00${per}`;
    let r = index.get(k);
    if (!r) {
      r = { name: pyStrip(orBlank(name)), per_box: per, count: 0, boxes: 0, lines: 0 };
      index.set(k, r);
      out.push(r);
    }
    r.count += count;
    r.lines += 1;
  }
  for (const r of out) r.boxes = r.count > 0 ? ceilInt(r.count / r.per_box) : 0;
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
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return NaN;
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

/**
 * The desktop's _job_box_money: counted lines [name, box size, count, box
 * price, the line's own money] -> poolBoxes' records (pooled by name and
 * box size), each with the money of the WHOLE boxes: price (the box price;
 * where his lines disagree, their average weighted by count, the prices
 * listed in `prices`), money (boxes x price), share (what the lines carry,
 * each its count's share of a box) and unpriced (lines with no price; the
 * boxes still hold their nails, at the others' price).
 */
export function jobBoxMoney(counted) {
  const recs = poolBoxes((counted || []).map(([n, per, c]) => [n, per, c]));
  const keyOf = (name, per) => `${pySplit(orBlank(name)).join(' ').toLowerCase()}\x00${per}`;
  const index = new Map(recs.map(r => [keyOf(r.name, Number(r.per_box)), r]));
  for (const r of recs) {
    Object.assign(r, { price: 0, money: 0, share: 0, unpriced: 0, prices: [], _w: 0, _c: 0 });
  }
  for (const [name, per0, count0, bp0, money0] of counted || []) {
    const per = pyFloat(per0 || 0);
    if (Number.isNaN(per)) continue;
    const r = index.get(keyOf(name, per));
    if (!r) continue;
    r.share += Number(money0 || 0);
    const bp = Number(bp0 || 0);
    const count = Number(count0 || 0);
    if (bp > 0) {
      if (r.prices.every(x => Math.abs(bp - x) > 0.005)) r.prices.push(bp);
      r._w += bp * count;
      r._c += count;
      if (!r.price) r.price = bp;
    } else {
      r.unpriced += 1;
    }
  }
  for (const r of recs) {
    if (r.prices.length > 1 && r._c > 0) r.price = pyRound(r._w / r._c, 2);
    r.money = pyRound(r.boxes * r.price, 2);
    delete r._w;
    delete r._c;
  }
  return recs;
}

/**
 * The desktop's _job_box_said: one plain sentence for a total that charges
 * the job's whole boxes while the items above it carry their share -- why
 * the two differ. `away`: the part of the items' share sitting under items
 * of another section (`awayName`, 'LABOR'), charged here instead. `older`:
 * {product name, lower case: boxes} that items not counting their nails
 * buy on their own box lines on the same report. '' when no money.
 */
export function jobBoxSaid(recs, away = 0, awayName = '', older = null) {
  const money = recs.reduce((s, r) => s + r.money, 0);
  if (!(money > 0)) return '';
  const share = recs.reduce((s, r) => s + r.share, 0);
  const boxes = recs.reduce((s, r) => s + (r.money > 0 ? r.boxes : 0), 0);
  const $ = v => `$${pyFixed(v, 2, true)}`;
  let s = `Nails and screws: ${pyG(boxes)} box${boxes !== 1 ? 'es' : ''} for the counted `
    + `nails and screws on this report, ${$(money)} at the box price. The items' `
    + `own lines carry ${$(share)} of it`;
  if (away > 0.004 && awayName) {
    s += ` (${$(away)} of it under ${awayName} items, charged here and not `
      + `in the ${awayName} total)`;
  }
  s += ", each its own count's share of a box";
  const rest = pyRound(money - share, 2);
  if (rest > 0.004) {
    s += `; the other ${$(rest)} is the part of the last box no item on this `
      + 'report uses'
      + (recs.some(r => r.unpriced) ? ' and the nails on lines with no price' : '');
  }
  s += '.';
  let more = 0;
  for (const r of recs) {
    const k = boxProductKey(r.name);
    const o = older || {};
    more += Number((Object.prototype.hasOwnProperty.call(o, k) ? o[k] : 0) || 0);
  }
  if (more > 0) {
    s += ` Items that do not count their nails buy ${countWords(more)} more `
      + `box${Math.abs(more - 1) > 1e-9 ? 'es' : ''} of these on their own box lines, `
      + 'in their own money.';
  }
  for (const r of recs.filter(x => x.prices.length > 1)) {
    s += ` ${r.name}: box prices differ on its lines (`
      + r.prices.map($).join(', ')
      + `), so its boxes are charged at their average by count, ${$(r.price)}.`;
  }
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
