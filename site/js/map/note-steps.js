/* The company's usual steps (settings.note_steps; an admin keeps the list in DCR Desktop 2, Settings → Company): which of
   them a project has already, which "Add all" would add. DCR Desktop 2's rules (dcrdesk/domain/note_steps.py): a step is on
   a project when a note there has its words, whatever the capitals and the spaces; it is done when all such notes are.

   Pure module. notes: activity rows as they are stored (text, done_at, created_at): a step is compared by its real words
   and shown through the page's mask. */

export const STEPS_MAX = 30;

const SPACE = /[ \t\n\r\f\v]+/g;
export function cleanStep(text) { return String(text == null ? "" : text).replace(SPACE, " ").replace(/^ +| +$/g, ""); }
export function stepKey(text) { return cleanStep(text).toLowerCase(); }

/** The list as the database keeps it: blanks and repeats dropped, the order kept. */
export function stepsOf(settings) {
  const seen = new Set(), out = [];
  ((settings && settings.note_steps) || []).forEach(function (v) {
    const step = cleanStep(v), key = stepKey(v);
    if (step && !seen.has(key)) { seen.add(key); out.push(step); }
  });
  return out.slice(0, STEPS_MAX);
}

/** Each step on a project: [{ text, state: "new" | "open" | "done", note }], note: the open one added first, else the
    one ticked off last. */
export function stepStates(steps, notes) {
  const by = new Map();
  (notes || []).forEach(function (n) {
    if (!n || (n.kind || "note") !== "note") return;
    const key = stepKey(n.text);
    if (!by.has(key)) by.set(key, []);
    by.get(key).push(n);
  });
  return (steps || []).map(function (text) {
    const found = by.get(stepKey(text)) || [];
    const open = found.filter(function (n) { return !n.done_at; });
    if (open.length) {
      return { text, state: "open", note: open.reduce(function (a, b) {
        const x = String(a.created_at || ""), y = String(b.created_at || "");
        return y < x || (y === x && Number(b.id) < Number(a.id)) ? b : a;
      }) };
    }
    if (found.length) return { text, state: "done", note: found.reduce(function (a, b) { return String(b.done_at) > String(a.done_at) ? b : a; }) };
    return { text, state: "new", note: null };
  });
}

/** The steps "Add all" adds, in the company's order: not on the project, and not on their way there. */
export function missingSteps(states, adding) {
  const busy = new Set((adding || []).map(stepKey));
  return (states || []).filter(function (s) { return s.state === "new" && !busy.has(stepKey(s.text)); }).map(function (s) { return s.text; });
}
