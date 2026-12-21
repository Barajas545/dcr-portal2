// xlsx.js — a small, dependency-free writer for styled Excel workbooks.
//
// The desktop app's Excel export is not a data dump: it bands sections by
// colour, bolds totals, indents associated materials under their parent, and
// formats money as money. That styling is the point — an estimator hands the
// sheet to a supplier. The popular browser spreadsheet libraries either drop
// cell styles entirely or put them behind a paid build, so this writes the
// XLSX itself.
//
// An .xlsx is a ZIP of XML parts. Everything here is stored uncompressed
// (method 0), which makes the ZIP writer twenty lines instead of a deflate
// implementation, and Excel does not care. A takeoff workbook is a few hundred
// KB either way.

const te = new TextEncoder();

// ── ZIP ───────────────────────────────────────────────────────────────────

let CRC_TABLE = null;
function crcTable() {
  if (CRC_TABLE) return CRC_TABLE;
  CRC_TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    CRC_TABLE[n] = c >>> 0;
  }
  return CRC_TABLE;
}

function crc32(bytes) {
  const t = crcTable();
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = t[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Build a ZIP from [{name, data:Uint8Array}]. Stored, no compression. */
function zip(files) {
  const chunks = [];
  const central = [];
  let offset = 0;

  for (const f of files) {
    const nameBytes = te.encode(f.name);
    const crc = crc32(f.data);
    const local = new Uint8Array(30 + nameBytes.length);
    const dv = new DataView(local.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);          // version needed
    dv.setUint16(6, 0, true);           // flags
    dv.setUint16(8, 0, true);           // method: stored
    dv.setUint16(10, 0, true);          // time
    dv.setUint16(12, 0x21, true);       // date (1996-01-01, a fixed stamp)
    dv.setUint32(14, crc, true);
    dv.setUint32(18, f.data.length, true);
    dv.setUint32(22, f.data.length, true);
    dv.setUint16(26, nameBytes.length, true);
    dv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    chunks.push(local, f.data);

    const cen = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x21, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, f.data.length, true);
    cv.setUint32(24, f.data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cen.set(nameBytes, 46);
    central.push(cen);

    offset += local.length + f.data.length;
  }

  let centralSize = 0;
  for (const c of central) centralSize += c.length;
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  return new Blob([...chunks, ...central, end], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

// ── XML ───────────────────────────────────────────────────────────────────

/** Excel refuses a file containing a character XML 1.0 does not allow: the control characters, U+FFFE and U+FFFF,
 *  and half of a surrogate pair. Each is stripped rather than writing a workbook that will not open (a whole pair, a
 *  character past U+FFFF, is kept). One pass, no look-behind (Portal 2's v37 review SEC37-L1: a work area's name
 *  reaches docProps/core.xml). */
function xmlSafe(s) {
  return String(s ?? '')
    .replace(/[\ud800-\udbff][\udc00-\udfff]|[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]/g, m => (m.length === 2 ? m : ''));
}

function esc(s) {
  // the characters XML 1.0 refuses left out (xmlSafe), here too: a number format or a sheet name never reaches the
  // file with one either
  return xmlSafe(String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;'));
}

function colName(n) {
  let s = '';
  n += 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

// ── styles ────────────────────────────────────────────────────────────────
//
// A style is declared once here and referenced by name from a cell. The
// palette matches the desktop export so the two workbooks look like one
// program produced them.

export const STYLES = {
  plain: {},
  bold: { bold: true },
  title: { bold: true, size: 14, color: 'FF1F3864' },
  subtitle: { size: 10, color: 'FF666666' },
  header: { bold: true, color: 'FFFFFFFF', fill: 'FF1F3864' },
  labor: { bold: true, color: 'FFF5C97A', fill: 'FF5A4410' },
  material: { bold: true, color: 'FF7AB8F5', fill: 'FF173A5E' },
  floor: { bold: true, color: 'FFFFFFFF', fill: 'FF005580' },
  category: { bold: true, color: 'FFFFFFFF', fill: 'FF2D5A27' },
  sub: { bold: true, color: 'FFFFFFFF', fill: 'FF3D3D00' },
  subtotal: { bold: true, color: 'FF1F3864', fill: 'FFDCE6F1' },
  grand: { bold: true, color: 'FFFFFFFF', fill: 'FF1F3864' },
  indent: { color: 'FF555555', indent: 2 },
  num: { numFmt: '#,##0.00' },
  numBold: { bold: true, numFmt: '#,##0.00' },
  money: { numFmt: '"$"#,##0.00' },
  moneyBold: { bold: true, numFmt: '"$"#,##0.00' },
  moneyGrand: { bold: true, numFmt: '"$"#,##0.00', color: 'FFFFFFFF', fill: 'FF1F3864' },
  int: { numFmt: '#,##0' },
  // A quantity rounded to 2 places before it is written, as the desktop's
  // Takeoff sheet writes an area or a length (f"{v:.2f}": no thousands
  // separator); the number holds Python's digits, so Excel has no tie left
  // to round its own way.
  fixed2: { numFmt: '0.00' },
  // A number under Excel's General, which shows its own digits -- as the
  // desktop's workbook shows every number it writes (a whole count bare, a
  // round(v, 4) to its four places, a '%g' quantity to its six digits).
  general: {},
  // A rate the export rounded to 4 places (the desktop's round(rate, 4)),
  // shown to its own digits as money: $0.125, $1.2346, $2.00.
  money4: { numFmt: '"$"#,##0.00##' },
  // ...and a counted nail line's price per nail, to its 6 places (desktop
  // 3.09: $55 a box of 3,000 is $0.018333 a nail)
  money6: { numFmt: '"$"#,##0.00####' },

  // The desktop's own workbook palette (TakeoffReportDialog._export_excel):
  // its head row, its LABOR / MATERIAL, Floor Level, Category and
  // Sub-Category bands, an item's row and its lines' rows (blue), and the
  // alternating rows of the Materials and All Items sheets. Each is written
  // only into a workbook a cell of which uses it. The head row is centred;
  // every band and data cell is set to the left, as the desktop's
  // data_cell and section_row set them -- a number too (the desktop's is
  // text), and the Rate and Total $ cells that wear the row's style.
  dHead: { bold: true, size: 9, color: 'FFFFFFFF', fill: 'FF37474F', align: 'center' },
  dLabor: { bold: true, size: 10, color: 'FFFFFFFF', fill: 'FF5A4410', align: 'left' },
  dMatl: { bold: true, size: 10, color: 'FFFFFFFF', fill: 'FF173A5E', align: 'left' },
  dFloor: { bold: true, size: 10, color: 'FFFFFFFF', fill: 'FF1F5F8B', align: 'left' },
  dCat: { bold: true, size: 10, color: 'FFFFFFFF', fill: 'FF2E7D32', align: 'left' },
  dSub: { bold: true, size: 10, color: 'FFFFFFFF', fill: 'FFBF360C', align: 'left' },
  dItem: { size: 9, fill: 'FFF5F5F5', align: 'left' },
  dLine: { size: 9, color: 'FF1565C0', fill: 'FFE3F2FD', align: 'left' },
  dAlt0: { size: 9, fill: 'FFFFFFFF', align: 'left' },
  dAlt1: { size: 9, fill: 'FFF0F4F8', align: 'left' },
  dAlt0Line: { size: 9, color: 'FF1565C0', fill: 'FFFFFFFF', align: 'left' },
  dAlt1Line: { size: 9, color: 'FF1565C0', fill: 'FFF0F4F8', align: 'left' },
};

/**
 * A style by name: one of STYLES, or several joined with '+' -- each one's
 * settings over the one before ('dItem+fixed2' is an item row's fill and
 * font with the 0.00 format), so a band's colours and a number's format need
 * no style of their own for every pair. Unknown names add nothing.
 */
export function styleOf(name) {
  return String(name || '').split('+').reduce((s, k) => Object.assign(s, STYLES[k] || {}), {});
}

const STYLE_ORDER = Object.keys(STYLES);
// The styles every workbook carries, in this order; every other style -- one
// added later, or two or more joined with '+' -- is written after them, only
// into a workbook a cell of which uses it, in the order the cells first use
// it: a workbook with no such cell is byte for byte what it was before they
// were added (the indexes before them never move).
const ALWAYS = STYLE_ORDER.slice(0, STYLE_ORDER.indexOf('money6'));

/** The styles a workbook writes, in order: ALWAYS, then the rest it uses. */
function styleOrder(used) {
  return [...ALWAYS, ...[...used].filter(k => !ALWAYS.includes(k))];
}

function buildStyles(order) {
  const numFmts = [];
  const numFmtIds = {};
  let nextFmt = 164;
  for (const key of order) {
    const f = styleOf(key).numFmt;
    if (f && !(f in numFmtIds)) {
      numFmtIds[f] = nextFmt++;
      numFmts.push(`<numFmt numFmtId="${numFmtIds[f]}" formatCode="${esc(f)}"/>`);
    }
  }

  const fonts = order.map(key => {
    const s = styleOf(key);
    return `<font><sz val="${s.size || 11}"/><name val="Calibri"/>` +
      (s.bold ? '<b/>' : '') +
      (s.color ? `<color rgb="${s.color}"/>` : '') +
      '</font>';
  });

  const fills = ['<fill><patternFill patternType="none"/></fill>',
                 '<fill><patternFill patternType="gray125"/></fill>'];
  const fillIndex = {};
  for (const key of order) {
    const c = styleOf(key).fill;
    if (c && !(c in fillIndex)) {
      fillIndex[c] = fills.length;
      fills.push(`<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>`);
    }
  }

  const xfs = order.map((key, i) => {
    const s = styleOf(key);
    const fillId = s.fill ? fillIndex[s.fill] : 0;
    const numId = s.numFmt ? numFmtIds[s.numFmt] : 0;
    const align = s.indent
      ? `<alignment indent="${s.indent}"/>`
      : s.align
        ? `<alignment horizontal="${s.align}" vertical="center" wrapText="0"/>`
        : '<alignment vertical="center" wrapText="0"/>';
    return `<xf numFmtId="${numId}" fontId="${i}" fillId="${fillId}" borderId="0" xfId="0"` +
      ` applyFont="1"${s.fill ? ' applyFill="1"' : ''}${s.numFmt ? ' applyNumberFormat="1"' : ''}` +
      ` applyAlignment="1">${align}</xf>`;
  });

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="${numFmts.length}">${numFmts.join('')}</numFmts>
<fonts count="${fonts.length}">${fonts.join('')}</fonts>
<fills count="${fills.length}">${fills.join('')}</fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
}

// ── sheets ────────────────────────────────────────────────────────────────

/**
 * One cell. A value that is a number is written as a number so Excel can sum
 * it; everything else becomes an inline string.
 *   { v: any, s: styleName, span: n }   span merges n columns from here.
 */
export function cell(v, s = 'plain', span = 0) {
  return { v, s, span };
}

function sheetXml(rows, { cols = [], freeze = 0, header = null, index = {} } = {}) {
  const merges = [];
  const body = rows.map((row, r) => {
    const cells = [];
    let c = 0;
    for (const raw of row) {
      const cellObj = raw && typeof raw === 'object' && 'v' in raw ? raw : { v: raw, s: 'plain', span: 0 };
      const ref = `${colName(c)}${r + 1}`;
      const sIdx = index[cellObj.s] ?? 0;
      const v = cellObj.v;
      if (v === null || v === undefined || v === '') {
        cells.push(`<c r="${ref}" s="${sIdx}"/>`);
      } else if (typeof v === 'number' && Number.isFinite(v)) {
        cells.push(`<c r="${ref}" s="${sIdx}"><v>${v}</v></c>`);
      } else {
        cells.push(`<c r="${ref}" s="${sIdx}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`);
      }
      if (cellObj.span > 1) {
        merges.push(`<mergeCell ref="${ref}:${colName(c + cellObj.span - 1)}${r + 1}"/>`);
        // A merged run still needs its covered cells present and styled, or
        // the band shows the default fill through the gap.
        for (let k = 1; k < cellObj.span; k++) {
          cells.push(`<c r="${colName(c + k)}${r + 1}" s="${sIdx}"/>`);
        }
        c += cellObj.span;
      } else {
        c += 1;
      }
    }
    return `<row r="${r + 1}">${cells.join('')}</row>`;
  });

  const colsXml = cols.length
    ? `<cols>${cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
    : '';
  const paneXml = freeze
    ? `<sheetView workbookViewId="0"><pane ySplit="${freeze}" topLeftCell="A${freeze + 1}" activePane="bottomLeft" state="frozen"/></sheetView>`
    : '<sheetView workbookViewId="0"/>';
  // The printed header's centre section (Page Layout, and paper): '&C' opens
  // it, and a '&' of the text itself is Excel's header code, so it is doubled
  // (the desktop's oddHeader.center.text = text.replace("&", "&&")). After
  // <mergeCells>, where the schema orders it. None: the sheet as before.
  const headerXml = header
    ? `<headerFooter><oddHeader>${esc(`&C${String(header).replace(/&/g, '&&')}`)}</oddHeader></headerFooter>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetViews>${paneXml}</sheetViews>
${colsXml}
<sheetData>${body.join('')}</sheetData>
${merges.length ? `<mergeCells count="${merges.length}">${merges.join('')}</mergeCells>` : ''}${headerXml}
</worksheet>`;
}

/**
 * Build a workbook.
 * @param {Array<{name:string, rows:Array<Array>, cols?:number[], freeze?:number}>} sheets
 * @param {{title?:string, header?:string}|null} [opts] what the workbook says
 *   it is of, beside its cells (desktop 3.08, a job of several takeoffs: "Takeoff:
 *   Deck"): `title` is the workbook's own title (docProps/core.xml dc:title,
 *   File > Info), `header` every sheet's printed header, centred. No cell, row
 *   or column moves. Without them the bytes are exactly as they always were.
 * @returns {Blob}
 */
export function writeWorkbook(sheets, opts = null) {
  const files = [];
  const push = (name, text) => files.push({ name, data: te.encode(text) });
  const title = opts && opts.title ? String(opts.title) : '';
  const header = opts && opts.header ? String(opts.header) : '';

  push('[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${title ? '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>\n' : ''}</Types>`);

  push('_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
${title ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>\n' : ''}</Relationships>`);

  push('xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${sheets.map((s, i) =>
      `<sheet name="${esc(safeSheetName(s.name))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>
</workbook>`);

  push('xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}
<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`);

  const used = new Set();
  for (const sh of sheets) {
    for (const row of sh.rows || []) {
      for (const c of row || []) if (c && typeof c === 'object' && 'v' in c) used.add(c.s);
    }
  }
  const order = styleOrder(used);
  const index = Object.fromEntries(order.map((k, i) => [k, i]));
  push('xl/styles.xml', buildStyles(order));
  sheets.forEach((s, i) => {
    push(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s.rows, { cols: s.cols, freeze: s.freeze, header, index }));
  });
  if (title) {
    // No date in it: the same workbook writes the same bytes.
    push('docProps/core.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
 xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/"
 xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>${esc(title)}</dc:title>
</cp:coreProperties>`);
  }

  return zip(files);
}

/** Excel rejects these characters in a tab name, and caps it at 31. */
function safeSheetName(name) {
  return String(name || 'Sheet').replace(/[\\/?*[\]:]/g, '-').slice(0, 31) || 'Sheet';
}
