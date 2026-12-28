/* Amounts that somebody typed into words (DCR Desktop 2 docs/PORTAL-PARITY.md §5.4): for each kind of words on the
   project page, who hides an amount from a person without "Sees prices", and by which rule. One table, by name; a page
   asks for its words by the name (ctx.words("activity")), so nothing is drawn whose rule nobody decided:
   tests/pp1-shown-words.test.mjs fails for a name that is not here and for a page that hides amounts on its own.

     by    "database"  the answer comes hidden (estimate_print, estimate_edit_read, takeoff_print); the page's rule is a
                       second lock over it and changes nothing;
           "page"      the words reach the browser as typed, as they reach Desktop 2 (the row rules know rows, not
                       words); the page hides the amounts before it draws, prints, copies, shares or searches them;
           "nobody"    a person without the right gets no row at all.
     rule  "$"         "$1,200" (money-mask.js, Desktop 2's mask_amounts). In free text only this one: the wide rule
                       would also hide the number of "invoice 1042";
           "wide"      "$", then the database's own app.scrub_money (scrub-money.js): "deposit 1,200" too.
     left  true        words that would show an amount are not offered at all (names to choose from).

   Pure: the caller says whether this person sees prices. */
import { maskAmounts } from "../money-mask.js";
import { scrubMoney } from "../scrub-money.js";

const RULES = { "$": maskAmounts, wide: (t) => scrubMoney(maskAmounts(t)) };
const row = (by, rule, what, more) => Object.freeze(Object.assign({ by, rule, what }, more));

export const WORDS = Object.freeze({
  estimate: row("database", "wide", "estimates, their groups and lines"),
  takeoff: row("database", "wide", "a takeoff, its groups and lines"),
  suggestion: row("database", "wide", "suggestions while naming a line", { left: true }),
  library: row("page", "wide", "entries of the item library, names offered in a takeoff", { left: true }),
  "line elsewhere": row("page", "wide", "a line's words outside the estimate: Progress chart, a task's or flag's line, plain text, a request for a quote"),
  invoice: row("page", "wide", "an invoice's description, lines, terms and notes, for Sees money without Sees prices"),
  activity: row("page", "$", "Activity and its steps, a line's log, a flag's note"),
  task: row("page", "$", "tasks and their updates"),
  journal: row("page", "$", "the journal and the daily report"),
  project: row("page", "$", "the project's own words, as Overview holds them: status note, scope of work and the other boxes"),
  file: row("page", "$", "names of files and folders, their descriptions, a photo's words"),
  mail: row("page", "$", "subjects in the list of sent mail"),
  "project note": row("nobody", "$", "Project notes"),
  quote: row("nobody", "$", "a quote and its notes"),
});

function rowOf(source) {
  const r = Object.prototype.hasOwnProperty.call(WORDS, source) ? WORDS[source] : null;
  if (!r) throw new Error("no rule for the words of “" + source + "” (js/map/shown-words.js)");
  return r;
}
const asText = (t) => (t === null || t === undefined ? "" : String(t));

/** The words of one kind as this person may see them: a function text -> text. An unknown kind throws at once. */
export function shownWords(source, prices) {
  const r = rowOf(source);
  if (prices === true) return asText;
  if (r.by === "nobody") return () => "";
  const hide = RULES[r.rule];
  return (t) => hide(asText(t));
}

/** True when these words may be shown to this person as they were typed: a name to choose from is offered only then,
    and a box holds only then what can be typed over. */
export function wordsAsTyped(source, text, prices) {
  return prices === true || shownWords(source, false)(text) === asText(text);
}
