/* Phone numbers as DCR writes them, "(805) 555-0124" (DCR Desktop 2 docs/PORTAL-PARITY.md §7): DCR Desktop 2's
   dcrdesk/domain/phone.py, rule for rule. The database formats every stored number by the same rules, one round of them
   (app.format_phone); all three answer the cases of tests/vectors/phone_cases.json, a copy of Desktop 2's file.

   * formatPhone(text)    as it is sent and stored: "Cell: (805) 555-0124 ext. 12 / (805) 555-0134"; null when blank.
     A field with a part that has digits and is no US number stays exactly as typed. Every form sends this, not the words
     as typed: the rule is run until nothing changes any more ("Bob or" before a line break needs a second round), so the
     next save of the same field changes nothing;
   * dialNumbers(text)    every number of a field that can be called: [{shown, dial}] ("+18055550124"). An extension is
     shown, never dialled; a number that is not a US one keeps its typed digits;
   * textNumbers(text)    the ones a text message goes to: no fax, no line with an extension (the database's phone_e164);
   * formatPartial(text)  what stands in the box while somebody still types;
   * telHref / smsHref    the links of one dialled number: digits and + only;
   * callsOf(text)        dialNumbers, or the field's digits when they are as many as one number has and words stand
     beside them; callHref(text) the link of the first of them ("" when there is none): never two numbers in one.

   Pure: no DOM, no network, no money code. */

const PART = /^(?:[:.-][ \t]*)*(?:([A-Za-z][A-Za-z.'& ]*[-:]?)[ \t]*)?(?:\+?1[ \t.-]*)?(?:\([ \t]*([2-9][0-9]{2})[ \t]*\)|([2-9][0-9]{2}))[ \t.+-]*([0-9]{3})[ \t.+-]*([0-9]{4})(?:[ \t]*,?[ \t]*(?:extension|ext\.?|x|#)[ \t]*[.:]?[ \t]*([0-9]{1,6}))?$/i;
/* the labels written one way */
const LABELS = Object.freeze({
  cell: "Cell", c: "Cell", mobile: "Cell", m: "Cell", office: "Office", o: "Office", work: "Office", w: "Office",
  home: "Home", h: "Home", landline: "Landline", fax: "Fax", f: "Fax", main: "Main", direct: "Direct",
});
const SEPARATOR = " / ";
/* where a field splits into parts; "&" and "and" only right after a number ("Bob & Sue: 805…" keeps its label) */
const AFTER_NUMBER = /([0-9])(?:[ \t]*&|[ \t]+and[ \t]+)[ \t]*/gi;
const SPLIT = /[ \t]*(?:\r\n|\r|\n|\/|;|,(?![ \t]*(?:extension|ext|x|#))|[ \t]+or[ \t]+)[ \t]*/i;

function digits(text) { return String(text).replace(/[^0-9]/g, ""); }
function trimmed(text) { return String(text == null ? "" : text).replace(/^[ \t\r\n\u00a0]+|[ \t\r\n\u00a0]+$/g, ""); }
function partsOf(text) {
  return text.replace(/\u00a0/g, " ").replace(AFTER_NUMBER, "$1\n").split(SPLIT)
    .map(function (p) { return p.replace(/^[ \t]+|[ \t]+$/g, ""); }).filter(Boolean);
}

/** One part of a field as a US number: {label, dial, ext, shown}, or null. */
function parsePart(part) {
  const m = PART.exec(part);
  if (!m) return null;
  const typed = (m[1] || "").replace(/[ \t]+$/, "");
  const word = typed.replace(/[ \t:.-]+$/, "").toLowerCase();
  const label = Object.prototype.hasOwnProperty.call(LABELS, word) ? LABELS[word] + ":" : typed;
  const area = m[2] || m[3];
  return { label: label, dial: "+1" + area + m[4] + m[5], ext: m[6] || "",
    shown: (label ? label + " " : "") + "(" + area + ") " + m[4] + "-" + m[5] + (m[6] ? " ext. " + m[6] : "") };
}

export function formatPhone(text) {
  let shown = once(text);
  for (let next = once(shown); next !== shown; next = once(shown)) shown = next;   // it ends: every round drops a separator
  return shown;
}
/** One round: app.format_phone. */
function once(text) {
  const t = trimmed(text);
  if (!t) return null;
  const out = [];
  let found = false;
  for (const part of partsOf(t)) {
    const n = parsePart(part);
    if (n) { found = true; out.push(n.shown); }
    else if (/[0-9]/.test(part)) return t;
    else out.push(part);
  }
  return found ? out.join(SEPARATOR) : t;
}

/** A number that is no US one ("+44 20 7946 0958", "555-0100"): its digits, the + kept; "" when it is none. */
function loose(part) {
  if (!/^\+?[0-9().\- \t]+$/.test(part)) return "";
  const d = digits(part);
  return d.length < 7 ? "" : (part.charAt(0) === "+" ? "+" : "") + d;
}

function numbers(text) {
  const t = trimmed(text);
  return (t ? partsOf(t) : []).map(function (part) {
    const n = parsePart(part);
    if (n) return n;
    const dial = loose(part);
    return dial ? { label: "", dial: dial, ext: "", shown: part } : null;
  }).filter(Boolean);
}
const plain = function (n) { return { shown: n.shown, dial: n.dial }; };

export function dialNumbers(text) { return numbers(text).map(plain); }
export function textNumbers(text) { return numbers(text).filter(function (n) { return !n.ext && n.label !== "Fax:"; }).map(plain); }

export function formatPartial(text) {
  const s = String(text == null ? "" : text);
  if (!s.trim() || !/^[0-9().\- ]*$/.test(s)) return s;
  const d = digits(s);
  if (!d || d.length > 10 || d.length <= 3 || d[0] === "0" || d[0] === "1") return s;
  return "(" + d.slice(0, 3) + ") " + (d.length <= 6 ? d.slice(3) : d.slice(3, 6) + "-" + d.slice(6));
}

const dialled = function (dial) { return String(dial == null ? "" : dial).replace(/[^0-9+]/g, ""); };
export function telHref(dial) { return "tel:" + dialled(dial); }
export function smsHref(dial) { return "sms:" + dialled(dial); }

/** The numbers to call. Words beside one ("(805) 555-0142 cell") make it no number for the rules above; when the digits
    of the whole field are as many as one number has, they are it (DCR Desktop 2's contact_actions.py does the same). */
export function oneNumber(text) {
  const t = String(text == null ? "" : text), d = digits(t), dial = d.length === 10 ? "+1" + d : d.length === 11 && d.charAt(0) === "1" ? "+" + d : "";
  return dial ? [{ shown: t.trim(), dial: dial }] : [];
}
export function callsOf(text) { const n = dialNumbers(text); return n.length ? n : oneNumber(text); }
export function callHref(text) { const n = callsOf(text); return n.length ? telHref(n[0].dial) : ""; }
