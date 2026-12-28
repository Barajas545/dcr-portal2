/* The project page's keys (DCR Desktop 2 docs/PORTAL-PARITY.md §4.0): one fixed set, listed by "?". Cmd on a Mac, Ctrl
   elsewhere. While a text box has the focus only the first three are heard (save, send, close). The browser's own keys
   are never taken: Cmd/Ctrl with N, T, W, R, D, F, J, U or a digit, and F5.

   makeKeys(o).read(event) -> null, or what the key asks for: {do: "save" | "send" | "close" | "help"},
   {do: "side", key} (g then a letter), {do: "tab", at} (g then 1 to 8: the place in the tab row, from 0),
   {do: "g"} (the g itself: the next key within NEXT_MS decides).

   Pure: no DOM; the page hands the events over and does what is asked. */

export const NEXT_MS = 1500;
/** The letter of each side section; a section still to come has none (map/project-tabs.js NOT_YET: the page asks only for the ones it draws). */
export const SIDE_KEYS = Object.freeze({ a: "activity", n: "notes", t: "tasks", f: "facts" });

export function onMac(nav) {
  const n = nav || (typeof navigator !== "undefined" ? navigator : {});
  return /mac|iphone|ipad|ipod/i.test(String((n.userAgentData && n.userAgentData.platform) || n.platform || ""));
}

/** Is this where people type? (A checkbox or a button is not.) */
export function isTyping(t) {
  if (!t) return false;
  if (t.isContentEditable) return true;
  const name = String(t.tagName || "").toUpperCase();
  if (name === "TEXTAREA" || name === "SELECT") return true;
  return name === "INPUT" && !/^(?:button|checkbox|radio|submit|reset|file|range|color|image)$/i.test(String(t.type || "text"));
}

export function makeKeys(opts) {
  const o = opts || {};
  const mac = !!o.mac;
  const now = o.now || Date.now;
  let g = 0;
  function read(e) {
    if (!e || e.isComposing || !e.key) return null;
    const after = g && now() - g < NEXT_MS;
    g = 0;
    const mod = mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
    if (mod && !e.altKey && !e.shiftKey) {
      if (e.key === "s" || e.key === "S") return { do: "save" };
      if (e.key === "Enter") return { do: "send" };
      return null;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return null;
    if (e.key === "Escape") return { do: "close" };
    if (isTyping(e.target)) return null;
    if (e.key === "?") return { do: "help" };
    if (e.shiftKey) return null;
    const k = e.key.length === 1 ? e.key.toLowerCase() : "";
    if (after) {
      if (Object.prototype.hasOwnProperty.call(SIDE_KEYS, k)) return { do: "side", key: SIDE_KEYS[k] };
      if (/^[1-8]$/.test(k)) return { do: "tab", at: Number(k) - 1 };
    }
    if (k === "g" && !e.repeat) { g = now(); return { do: "g" }; }
    return null;
  }
  return { read: read };
}

/** What "?" lists: [[keys, what]]. sections, tabs: the ones this person has (map/project-tabs.js sideRow, tabRow). */
export function keyList(mac, sections, tabs) {
  const mod = mac ? "⌘" : "Ctrl+";
  const letter = function (key) { return Object.keys(SIDE_KEYS).find(function (l) { return SIDE_KEYS[l] === key; }); };
  return [[mod + "S", "Save now"], [mod + "Enter", "Send the note or the update you are writing"], ["Esc", "Close what is open"]]
    .concat((sections || []).map(function (s) { return ["g, then " + letter(s.key), s.title]; }),
      (tabs || []).slice(0, 8).map(function (t, i) { return ["g, then " + (i + 1), t.title]; }),
      [["← →", "Along the tabs, when one of them has the focus"], ["?", "This list"]]);
}
