// assemblies.js — the materials hung off one takeoff item.
//
// An associated item is a material or labor line that belongs to a measured
// item: the studs in a wall, the nails in the studs, the hours to stand it up.
// Its quantity is one of exactly two things and nothing in between:
//
//   total     a flat number, whatever the parent measures
//   per_unit  a rate, multiplied by the parent's own measured value
//
// The legacy field `qty_per` means per_unit. There is no unit conversion and
// no coverage factor anywhere in this model — if a supplier sells OSB by the
// sheet and the wall is measured in square feet, the estimator enters the rate
// per square foot. Inventing a conversion here would put an unchecked number
// into a bid.

import * as D from './dialogs.js';
import { assemblyTotal, notesWithPurpose, finiteOrZero } from '../core/measure.js';
import { attachSearch, catalogPrice } from './catalog.js';
import { pyG, pyMoney } from '../core/pyformat.js';
import {
  lineKey, lineRole, lineAddRoles, addRoleOf, numWords, extraWords, isApplied,
  rolesOf, roleWords, isPlainRole, EXCLUDED_MARK, LINE_OUT_PREFIX, countedBoxOf, countedBoxPrice, boxPriceWords, countWords, catalogBoxSize,
  QTY_FROM_COUNT_KEY, pyFloat0, isLaborCost,
} from '../core/framing-lines.js';
import { pyFixed, qtCents, qtBoxTyped } from '../core/pyformat.js';

/** The "Per <hint>" label, by what the parent measures. */
const UNIT_HINT = {
  area: 'sq ft', slope_area: 'sq ft', grid: 'sq ft', tile: 'sq ft',
  distance: 'ft', polyline: 'ft',
};

function hintFor(type) { return UNIT_HINT[type] || 'item'; }

const UNIT_OPTIONS = [
  'each', 'sq ft', 'ft', 'lf', 'sheet', 'board', 'bag', 'box', 'bundle',
  'roll', 'gal', 'lb', 'ton', 'cy', 'hour', 'day', 'ls',
];

/**
 * One line edited in the form: MERGED over the line it was (desktop
 * AssociatedItemsManagerDialog._edit_item). What the form does not show --
 * the framing engine's flag and key, its notes and spec, an extra's record,
 * a counted nail line's box, an applied list's mark, the catalog code --
 * rides on, or the desktop's next recompute bought the line twice, never
 * boxed the nails, and lost the frozen line. A quantity typed over an
 * engine line is an override the next recompute respects.
 *
 * Boxes that came back from his count when he unticked 'Count nails and
 * screws' on the desktop (box_qty_from_count) are his count only until he
 * types over the line: a quantity or a Per/Total choice changed here is his
 * own, and the record goes (desktop 3.10 _edit_item), so ticking Count again
 * on the desktop does not bring the old count back. A price, a name or an
 * untouched OK keeps it.
 */
export function mergeEdit(old, patch) {
  const merged = { ...old, ...patch };
  if (merged.framing_gen) {
    const was = Number(old.qty || 0);
    const now = Number(merged.qty || 0);
    if (Number.isFinite(was) && Number.isFinite(now) && Math.abs(now - was) > 1e-9) {
      merged.qty_override = now;
    }
  }
  if (QTY_FROM_COUNT_KEY in merged) {
    // float(new or 0) - float(old or 0); a number that will not read counts as moved
    const now = pyFloat0(merged.qty);
    const was = pyFloat0(old.qty);
    const moved = now === undefined || was === undefined || Math.abs(now - was) > 1e-9;
    if (moved || (merged.qty_mode || 'total') !== (old.qty_mode || 'total')) {
      delete merged[QTY_FROM_COUNT_KEY];
    }
  }
  return merged;
}

/** desktop _delete_item: removing an engine line is remembered by its key. */
export function noteRemoved(suppressed, gone) {
  if (gone && gone.framing_gen) {
    const k = lineKey(gone);
    if (!suppressed.includes(k)) suppressed.push(k);
  }
}

/**
 * desktop AssociatedItemsManagerDialog.accept, as what to write: the lines,
 * framing_suppressed (the removed engine lines still absent, or undefined to
 * take the key off) and framing_line_adds (undefined to take it off). A
 * quantity typed over the ONE line carrying an extra is the later word:
 * the extra goes, from the line and from the item. Stored extras are kept
 * as they are saved but for the one dropped (the desktop reads them again
 * on every recompute).
 */
export function materialsResult(item, lines, suppressed) {
  const present = new Set(lines.filter(ai => ai && ai.framing_gen).map(lineKey));
  const sup = suppressed.filter(k => !present.has(k));
  let adds = item.framing_line_adds;
  if (lineAddRoles(item).size) {
    const raw = { ...adds };
    for (const ai of lines) {
      const fa = ai && ai.framing_add;
      if (!(ai && ai.framing_gen && ai.qty_override != null
        && fa && typeof fa === 'object' && !Array.isArray(fa))) continue;
      const role = lineRole(ai);
      if (!role || !lineAddRoles({ framing_line_adds: raw }).has(role)) continue;
      for (const k of Object.keys(raw)) if (addRoleOf(k) === role) delete raw[k];
      delete ai.framing_add;
      delete ai.framing_qty;
    }
    adds = lineAddRoles({ framing_line_adds: raw }).size ? raw : undefined;
  }
  return {
    associated_items: lines,
    framing_suppressed: sup.length ? sup : undefined,
    framing_line_adds: adds,
  };
}

/** desktop _item_row: which numbers are the engine's and which are his. */
export function engineWords(l) {
  if (!l || !l.framing_gen) return '';
  const fa = l.framing_add;
  if (l.qty_override != null) return '· typed over';
  if (fa && typeof fa === 'object' && !Array.isArray(fa)) {
    return `· engine ${numWords(l.framing_qty)} + ${extraWords(fa)}`
      + ' (typing a quantity here replaces the extra)';
  }
  return '· engine';
}

/**
 * What the desktop decided about this item's framing list that this app can
 * neither show nor redo, in plain words (or []).
 */
export function framingNotes(item) {
  const out = [];
  if (isApplied(item)) {
    out.push('Applied on the desktop: this list stays as it is when the shape or the '
      + 'answers change. Lines edited here stay as typed; Un-apply on the desktop '
      + 'brings the automatic list back.');
  }
  // (desktop 3.09: the list carries a mark, and may name a line of several
  // purposes to leave out whole -- said as such, never as roles)
  const all = rolesOf(item && item.framing_excluded);
  const left = all.filter(isPlainRole);
  const whole = all.filter(r => r.startsWith(LINE_OUT_PREFIX))
    .map(r => r.slice(LINE_OUT_PREFIX.length));
  if (left.length || whole.length) {
    let t = "Left out in the desktop's framing window (Do not include): "
      + `${(left.length ? left : whole).map(roleWords).join(', ')}.`;
    if (whole.length) {
      t += ` Where one of those lines also bought something else, all of that line is left out: `
        + `${whole.map(roleWords).join(', ')}.`;
    } else if (!all.includes(EXCLUDED_MARK)) {
      t += ' Saved by a desktop build before 3.09: where one of those lines also bought '
        + 'something else, the desktop works out on opening whether all of it was left out.';
    }
    out.push(`${t} They are in no report.`);
  }
  return out;
}

/**
 * The manager: the full list for one item, with running totals.
 * Resolves with what to write (materialsResult), or null if cancelled.
 */
export function openAssemblyManager(item) {
  const parentValue = finiteOrZero(item.value);
  const hint = hintFor(item.type);
  let lines = (item.associated_items || []).map(l => ({ ...l }));
  // the engine lines he removed: dialog state until OK (desktop _suppressed)
  const suppressed = Array.isArray(item.framing_suppressed) ? [...item.framing_suppressed] : [];

  return D.showDialog(close => {
    const body = D.el('div');

    const head = D.el('div', 'hint');
    head.style.cssText = 'margin-bottom:10px;color:#bdbdbd;font-size:12px';
    head.textContent =
      `${item.name || item.label || 'Item'} — ${pyG(parentValue)} ${hint}. A "per unit" line multiplies by that figure.`;
    body.appendChild(head);
    for (const t of framingNotes(item)) {
      const n = D.el('div', 'hint', t);
      n.style.cssText = 'margin-bottom:8px;color:#d8c87a;font-size:12px';
      body.appendChild(n);
    }

    const wrap = D.el('div');
    wrap.style.cssText = 'max-height:46vh;overflow:auto;border:1px solid #2c2c2c;border-radius:6px';
    const table = D.el('table', 'grid');
    const thead = D.el('thead');
    const hr = D.el('tr');
    for (const [label, cls] of [['Material', ''], ['Qty', 'num'], ['Unit', ''],
      ['Total', 'num'], ['Unit cost', 'num'], ['Cost', 'num'], ['Type', ''], ['', '']]) {
      hr.appendChild(D.el('th', cls, label));
    }
    thead.appendChild(hr);
    table.appendChild(thead);
    const tb = D.el('tbody');
    table.appendChild(tb);
    wrap.appendChild(table);
    body.appendChild(wrap);

    const foot = D.el('div');
    foot.style.cssText = 'margin-top:10px;font-size:12px;color:#bdbdbd;text-align:right';
    body.appendChild(foot);

    const draw = () => {
      tb.textContent = '';
      let cost = 0;
      lines.forEach((l, i) => {
        const total = assemblyTotal(l, parentValue);
        const lineCost = total * (Number(l.unit_cost) || 0);
        cost += lineCost;
        const tr = D.el('tr');
        const nameCell = D.el('td', null, l.name || '(unnamed)');
        if (l.purpose || l.notes) {
          const n = D.el('div', null, notesWithPurpose(l));
          n.style.cssText = 'font-size:10.5px;color:#7d7d7d;margin-top:2px';
          nameCell.appendChild(n);
        }
        tr.appendChild(nameCell);
        const qtyText = (l.qty_mode ?? (('qty_per' in l) ? 'per_unit' : 'total')) === 'per_unit'
          ? `${num(l.qty ?? l.qty_per)} per ${hint}`
          : num(l.qty ?? l.qty_per);
        const qtyCell = D.el('td', 'num', qtyText);
        const ew = engineWords(l);
        if (ew) {
          const w = D.el('div', null, ew);
          w.style.cssText = 'font-size:10.5px;color:#4aa8d8;margin-top:2px;white-space:normal';
          qtyCell.appendChild(w);
        }
        tr.appendChild(qtyCell);
        tr.appendChild(D.el('td', null, l.unit || 'each'));
        tr.appendChild(D.el('td', 'num', num(total)));
        // a counted nail or screw line is priced by the BOX (desktop 3.09
        // _item_row): "$45.00 per box of 2,500 (this item: $15.39)"
        const bp = countedBoxPrice(l);
        tr.appendChild(D.el('td', 'num', bp > 0
          ? `${boxPriceWords(bp, countedBoxOf(l))} (this item: ${money((Number(l.unit_cost) || 0) * total)})`
          : l.unit_cost ? money(l.unit_cost) : ''));
        tr.appendChild(D.el('td', 'num', lineCost ? money(lineCost) : ''));
        tr.appendChild(D.el('td', null, isLaborCost(l.cost_type) ? 'Labor' : 'Material'));

        const act = D.el('td');
        const edit = D.el('button', null, '✎');
        edit.style.cssText = 'background:none;border:0;color:#8ab;cursor:pointer;font-size:13px';
        edit.title = 'Edit';
        edit.addEventListener('click', async ev => {
          ev.stopPropagation();
          const patch = await editLine(item, lines[i], hint);
          if (patch) { lines[i] = mergeEdit(lines[i], patch); draw(); }
        });
        const del = D.el('button', null, '✕');
        del.style.cssText = 'background:none;border:0;color:#c88;cursor:pointer;font-size:13px';
        del.title = 'Remove';
        del.addEventListener('click', ev => {
          ev.stopPropagation();
          noteRemoved(suppressed, lines.splice(i, 1)[0]);
          draw();
        });
        act.append(edit, del);
        tr.appendChild(act);
        tr.addEventListener('dblclick', async () => {
          const patch = await editLine(item, lines[i], hint);
          if (patch) { lines[i] = mergeEdit(lines[i], patch); draw(); }
        });
        tb.appendChild(tr);
      });
      if (!lines.length) {
        const tr = D.el('tr');
        const td = D.el('td', null, 'No materials on this item yet.');
        td.colSpan = 8;
        td.style.cssText = 'color:#585858;font-style:italic;padding:18px;text-align:center';
        tr.appendChild(td);
        tb.appendChild(tr);
      }
      foot.textContent = cost
        ? `${lines.length} line${lines.length === 1 ? '' : 's'}   ·   ${money(cost)}`
        : `${lines.length} line${lines.length === 1 ? '' : 's'}`;
    };
    draw();

    return D.dlg({
      title: 'Associated Materials',
      wide: true,
      body,
      buttons: [
        D.button('Add material…', '', async () => {
          const line = await editLine(item, null, hint);
          if (line) { lines.push(line); draw(); }
        }),
        D.button('Cancel', '', () => close(null)),
        D.button('OK', 'primary', () => close(materialsResult(item, lines, suppressed))),
      ],
    });
  });
}

/** The line form's price box: $0.00 to $999,999.00 on a counted line's box
 *  price, -$999,999.00 to $999,999.00 on any other line, which may be a
 *  credit (desktop AssociatedItemDialog _cost_spin setRange). */
export function lineBoxRange(boxOf) {
  return [boxOf ? 0 : -999999, 999999];
}

/**
 * A number as a line form's price box holds it when the PROGRAM puts it
 * there (desktop _cost_spin.setValue: the box opening on the line's price, a
 * catalog pick): to the cent, a half cent away from zero as Qt rounds
 * (qtCents), within the box's range.
 */
export function lineBox(v, boxOf) {
  const [lo, hi] = lineBoxRange(boxOf);
  return Math.min(Math.max(qtCents(v), lo), hi);
}

/**
 * The price box on a line's form: what it shows (desktop AssociatedItemDialog:
 * a counted nail or screw line shows the price of ONE BOX, to the cent as
 * its box holds it; any other line its own price).
 */
export function priceShown(ex) {
  // (as the box holds it: to the cent, $0.00 to $999,999.00 -- 500 a nail in
  // boxes of 2,500 shows $999,999.00 there, not $1,250,000.00)
  const boxOf = countedBoxOf(ex);
  return boxOf ? pyFixed(lineBox(countedBoxPrice(ex), boxOf), 2) : String(ex.unit_cost ?? 0);
}

/**
 * ...and the price the line keeps when OK is pressed with `typed` in the box
 * and `unit` in the Unit box (desktop _unit_cost_out / _by_box): per nail on
 * a counted line priced by the box (the box price / the box size); a box
 * left as it was shown keeps the line's own price exactly, so a per-nail
 * price written elsewhere is not rounded through two places. Any other line
 * left as shown keeps its own price too (a credit of -$250.005 is not
 * rounded by the box's two places), and a price typed on it is held as the
 * desktop's box holds it: to the cent, -$999,999.00 to $999,999.00 (a line
 * may be a credit; a box price never goes below $0.00).
 *
 * "As shown" is the desktop's test: the box's value against the value it
 * opened with, both as the box holds them -- so a box price over $999,999
 * (500 a nail in boxes of 2,500 shows $999,999.00 there) left alone keeps
 * the line's price, and is not re-priced at $999,999 / 2,500.
 */
export function priceOut(ex, typed, unit) {
  const boxOf = countedBoxOf(ex);
  const ucIn = Number(ex.unit_cost || 0) || 0;
  const byBox = !!boxOf && String(unit || '').trim().toUpperCase() === 'EA';
  // what the box opened holding (set by the program), and what it holds on
  // OK: the same when he left it; else what the desktop's box holds after
  // the same keys (a third decimal and a seventh whole digit refused, not
  // rounded or capped; keys that make no number leave it as it opened)
  const shown = lineBox(boxOf ? countedBoxPrice(ex) : ucIn, boxOf);
  const text = String(typed ?? '').trim();
  const v = text === priceShown(ex) ? shown : qtBoxTyped(text, ...lineBoxRange(boxOf), shown);
  if (boxOf && Math.abs(v - shown) < 1e-9 && (byBox || !ucIn)) return ucIn;
  if (!boxOf && Math.abs(v - shown) < 1e-9) return ucIn;
  if (byBox) return v / boxOf;
  return v;
}

/** A catalog pick ticks Labor or Material by the row's kind, read by the
 *  one rule (desktop _mcat_fill: _is_labor(it.get("kind"))): a row stored
 *  'Labor' or 'LABOR' is labor, as every report reads it. */
export function pickKind(radios, kind) {
  const want = isLaborCost(kind) ? 'labor' : 'material';
  for (const r of radios.querySelectorAll('input')) r.checked = r.value === want;
}

/** One material line. Resolves with the line, or null on cancel. */
export function editLine(parent, existing, hint) {
  const ex = existing || {};
  const mode = ex.qty_mode ?? (('qty_per' in ex && !('qty_mode' in ex)) ? 'per_unit' : 'total');

  return D.showDialog(close => {
    const form = D.el('div', 'form');

    const name = D.field(form, 'Material', D.input(ex.name || ''),
      'Start typing to search the catalog — 248d, 2x4x8, 1/2 cdx…');
    const unitCostRef = { node: null };
    const unitRef = { node: null };
    const kindRef = { node: null };

    // A counted nail or screw line (1,841 EA, sold in boxes of 2,500) is
    // priced by the BOX (desktop 3.09 AssociatedItemDialog): the box shows
    // and takes the price of one box, and the line keeps it per nail, so its
    // count x its price is this item's share of a box.
    const boxOf = countedBoxOf(ex);
    // what a catalog pick on a counted line is checked against: its product,
    // and the last name it was given
    const codeIn = String(ex.catalog_code || '');
    let nameOk = String(ex.name || '');
    const costHintRef = { node: null };
    const syncCostRef = { fn: () => {} };

    // A catalog pick fills in the price, the unit and Material/Labor, then
    // moves on to the quantity — the name is settled, the question is how many.
    const detach = attachSearch(name, it => {
      const price0 = catalogPrice(it.price);
      if (boxOf) {
        // A counted line keeps its box size (the job pools it in boxes of
        // that size), so a row sold in another size of box is not taken;
        // the same product (its code) is the same box. Its unit stays EA,
        // and the catalog's price goes in as the price of ONE BOX: a box
        // row's price as it is, a price per piece times the box size, any
        // other unit's not at all (desktop _mcat_fill).
        const unitUp = String(it.unit || '').toUpperCase();
        const same = !!it.code && String(it.code) === codeIn;
        const size = same ? boxOf : catalogBoxSize(it);
        if (size && Math.abs(size - boxOf) > 1e-9) {
          name.value = nameOk;
          if (costHintRef.node) {
            costHintRef.node.textContent = `Not taken: “${it.name || ''}” comes in boxes of `
              + `${countWords(size)}, and this line counts its nails or screws `
              + `in boxes of ${countWords(boxOf)}. To buy that product, untick `
              + "'Count nails and screws' in the framing window on the desktop, or add it as "
              + 'a line of its own';
          }
          return;
        }
        name.value = it.name || '';
        nameOk = name.value;
        syncCostRef.fn();
        let price = price0;
        if (!size) {
          if (price > 0 && costHintRef.node) {
            costHintRef.node.textContent = 'The catalog does not say how many come in a box of '
              + `“${it.name || ''}”, so its $${pyFixed(price, 2, true)} was `
              + `not put in: type the price of one box of ${countWords(boxOf)}`;
          }
          price = 0;
        }
        // (to the cent, as the desktop's box holds it)
        if (price > 0 && unitUp === 'BOX') unitCostRef.node.value = pyFixed(lineBox(price, boxOf), 2);
        else if (price > 0 && (unitUp === 'EA' || unitUp === 'PC')) {
          unitCostRef.node.value = pyFixed(lineBox(price * boxOf, boxOf), 2);
        }
        if (kindRef.node) pickKind(kindRef.node, it.kind);
        updateReadout();
        qty.focus();
        qty.select();
        return;
      }
      const price = price0;
      // (as the desktop's box holds a price put in it: setValue)
      if (price > 0 && unitCostRef.node) unitCostRef.node.value = String(lineBox(price, boxOf));
      if (unitRef.node) unitRef.node.value = String(it.unit || 'each').toLowerCase();
      if (kindRef.node) pickKind(kindRef.node, it.kind);
      qty.focus();
      qty.select();
    });

    const purpose = D.field(form, 'Purpose', D.input(ex.purpose || ''),
      'What it is for. Prints on the yard sheet.');

    const qty = D.field(form, 'Quantity',
      D.input(String(ex.qty ?? ex.qty_per ?? 1), 'number',
        { step: '0.001', min: '0.001', max: '99999' }));

    const modeWrap = D.el('div', 'radio-row');
    const mkMode = (v, label) => {
      const l = D.el('label');
      const r = D.input('', 'radio');
      r.name = 'qtyMode';
      r.value = v;
      r.checked = mode === v;
      r.addEventListener('change', updateReadout);
      l.append(r, D.el('span', null, label));
      modeWrap.appendChild(l);
    };
    mkMode('total', 'Total');
    mkMode('per_unit', `Per ${hint}`);
    D.field(form, 'Quantity is', modeWrap);

    const unit = D.field(form, 'Unit',
      D.combo(ex.unit || 'each', UNIT_OPTIONS, 'assemblyUnits'));
    unitRef.node = unit.input;

    // On a counted line the box shows the price of one box, to the cent as
    // the desktop's box does; an untouched OK keeps the stored price exactly.
    const unitCost = D.field(form, boxOf ? 'Box price' : 'Unit cost',
      D.input(priceShown(ex), 'number', { step: '0.01', min: '0' }));
    unitCostRef.node = unitCost;
    // ...and takes the keys the desktop's box takes
    D.holdAsDesktopBox(unitCost, ...lineBoxRange(boxOf));
    const costLabel = unitCost.previousElementSibling;
    if (boxOf) {
      // A counted line's unit is the count's (EA): a unit typed over it
      // turned 855 nails into 855 boxes at the box price
      unit.input.disabled = true;
      unit.input.title = 'This line is a count of nails or screws (EA); the job totals buy '
        + "the boxes. To buy whole boxes on this item instead, untick 'Count nails and "
        + "screws' in its framing window on the desktop.";
      const hint = D.el('div', 'hint');
      hint.dataset.role = 'box-price-hint';
      unitCost.after(hint);
      costHintRef.node = hint;
    }
    // desktop _by_box / _sync_cost_words
    const byBox = () => !!boxOf && unit.value_().trim().toUpperCase() === 'EA';
    syncCostRef.fn = () => {
      if (!costHintRef.node) return;
      if (byBox()) {
        if (costLabel) costLabel.textContent = 'Box price';
        costHintRef.node.textContent = `per box of ${countWords(boxOf)} — this item is charged its `
          + "count's share of a box; the job totals buy whole boxes. The unit "
          + 'stays EA: it is a count';
      } else {
        if (costLabel) costLabel.textContent = 'Unit cost';
        costHintRef.node.textContent = 'per unit — leave 0 if unpriced';
      }
    };
    syncCostRef.fn();
    // desktop _unit_cost_out: per nail on a counted line (the box price / the
    // box size); a box left as it was shown keeps the line's own price
    const unitCostOut = () => priceOut(ex, unitCost.value, unit.value_());

    const kind = D.field(form, 'Type', D.costRadios(ex.cost_type || 'material'));
    kindRef.node = kind;

    const floor = D.field(form, 'Floor / Level',
      D.combo(ex.floor_level || '', D.classChoices('floor_level'), 'aiFloor'),
      'Blank inherits the parent item’s.');
    const cat = D.field(form, 'Group / Trade',
      D.combo(ex.category || '', D.classChoices('category'), 'aiCat'));
    const sub = D.field(form, 'Sub-group', D.input(ex.sub_category || ''));

    const notes = document.createElement('textarea');
    notes.value = ex.notes || '';
    D.field(form, 'Notes', notes);

    const readout = D.el('div', 'hint');
    form.appendChild(D.el('label', null, ''));
    form.appendChild(readout);

    function updateReadout() {
      const m = modeWrap.querySelector('input:checked')?.value || 'total';
      const q = Number(qty.value) || 0;
      const pv = Number(parent.value) || 0;
      const total = m === 'total' ? q : q * pv;
      const c = total * unitCostOut();
      readout.textContent = m === 'total'
        ? `${num(total)} ${unit.value_() || 'each'}${c ? `   ·   ${money(c)}` : ''}`
        : `${num(q)} × ${num(pv)} ${hint} = ${num(total)} ${unit.value_() || 'each'}` +
          `${c ? `   ·   ${money(c)}` : ''}`;
    }
    for (const n of [qty, unitCost, unit.input]) n.addEventListener('input', updateReadout);
    updateReadout();

    const accept = () => {
      const n = name.value.trim();
      if (!n) { name.focus(); return; }
      unitCost.settleKeys?.();
      detach();
      close({
        name: n,
        purpose: purpose.value.trim(),
        qty: Number(qty.value) || 0,
        qty_mode: modeWrap.querySelector('input:checked')?.value || 'total',
        unit: unit.value_().trim() || 'each',
        unit_cost: unitCostOut(),
        cost_type: kind.value_(),
        floor_level: floor.value_().trim(),
        category: cat.value_().trim(),
        sub_category: sub.value.trim(),
        notes: notes.value,
      });
    };
    form.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' && ev.target.tagName !== 'TEXTAREA') { ev.preventDefault(); accept(); }
    });

    return D.dlg({
      title: existing ? 'Edit Material' : 'Associated Material',
      body: form,
      buttons: [
        D.button('Cancel', '', () => { detach(); close(null); }),
        D.button('OK', 'primary', accept),
      ],
    });
  });
}

/** A material's quantity, as the desktop's material rows write it: f"{q:g}". */
function num(v) {
  return pyG(Number(v) || 0);
}

/** Money, as the desktop writes it: f"${x:,.2f}". */
function money(v) {
  return pyMoney(v);
}
