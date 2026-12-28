// The project pages' colours (DCR Desktop 2 docs/PORTAL-PARITY.md §3.5): Desktop 2's surfaces, borders, greys, group
// yellow, tag and lane colours, light and dark, held against its theme.py when it is beside this repo; the Portal's own
// blue kept once in css/styles.css and no longer in four pages; boxes of 16 px and targets of 44 px for a finger.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { laneColor, STATUS_ORDER } from "../site/js/map/status.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(path.join(HERE, "..", "site", rel), "utf8").replace(/\r\n/g, "\n");
const D2 = path.resolve(process.env.DCR_DESKTOP2_DIR || path.join(HERE, "..", "..", "DCR Desktop 2"));
const THEME = path.join(D2, "dcrdesk", "ui", "theme.py");
const noDesktop = !existsSync(THEME) && "DCR Desktop 2 is not on this PC (DCR_DESKTOP2_DIR)";
const CSS = read("css/styles.css").replace(/\/\*[\s\S]*?\*\//g, "");

/** The custom properties of every rule whose selector is exactly `sel` (inside `media` when given). */
function vars(sel, media) {
  let src = CSS;
  if (media) {
    const at = src.indexOf(media);
    assert.ok(at !== -1, media);
    let depth = 0, i = src.indexOf("{", at);
    const from = i + 1;
    for (; i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}" && --depth === 0) break; }
    src = src.slice(from, i);
  } else src = src.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
  const out = {};
  for (const m of src.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].trim() !== sel) continue;
    for (const d of m[2].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+)/g)) out[d[1]] = d[2].trim();
  }
  return out;
}

// this site's name of a colour: Desktop's token
const SAME = {
  "--d2-bg": "bg", "--d2-surface": "surface", "--d2-surface-2": "surface2", "--d2-border": "border", "--d2-text": "text", "--d2-muted": "muted",
  "--group": "groupName", "--tag": "magenta",
  "--lane-on-hold": "laneOnHold", "--lane-new": "laneNew", "--lane-estimating": "laneEstimating", "--lane-sent": "laneSent",
  "--lane-approved": "laneApproved", "--lane-in-progress": "laneInProgress", "--lane-completed": "laneCompleted", "--lane-more": "laneMore",
};

test("the colours are Desktop 2's, light and dark, and both of the page's dark blocks say the same", { skip: noDesktop }, () => {
  const py = readFileSync(THEME, "utf8").replace(/\r\n/g, "\n");
  const hexes = (name) => {
    const block = new RegExp("^" + name + ": [^\\n]*\\{\\n([\\s\\S]*?)^\\}", "m").exec(py);
    assert.ok(block, name + " in theme.py");
    return Object.fromEntries(Array.from(block[1].matchAll(/"([A-Za-z0-9]+)": "(#[0-9A-Fa-f]{6})"/g)).map((m) => [m[1], m[2].toUpperCase()]));
  };
  const days = hexes("DAYLIGHT_TOKENS"), nights = hexes("MIDNIGHT_TOKENS");
  const light = vars(":root");
  const dark = vars(':root[data-theme="dark"]');
  const auto = vars(':root:not([data-theme="light"])', "@media (prefers-color-scheme: dark)");
  let held = 0;
  for (const [mine, field] of Object.entries(SAME)) {
    const day = days[field], night = nights[field];
    if (!day || !night) continue;
    held += 1;
    assert.equal(light[mine].toUpperCase(), day, mine + " by day");
    assert.equal(dark[mine].toUpperCase(), night, mine + " by night");
    assert.equal(auto[mine].toUpperCase(), night, mine + " by night, the phone's own setting");
  }
  assert.equal(held, Object.keys(SAME).length, "every colour was found in theme.py");
});

test("the Portal's own blue is kept once: no page carries a copy, and the project page wears Desktop's surfaces", () => {
  const root = vars(":root");
  for (const v of ["--acc", "--acc-2", "--tint", "--tint-2", "--gold", "--err", "--purple"]) assert.ok(root[v], v + " in css/styles.css");
  for (const page of ["board.html", "project.html", "logs.html", "search.html"]) assert.ok(!/--(acc|acc-2|tint|tint-2|gold|purple|group|tag)\s*:/.test(read(page)), page + " has no copy of its own");
  assert.match(read("project.html"), /<body class="pj-page">/);
  assert.equal(vars(".pj-page")["--surface"], "var(--d2-surface)");
  assert.match(read("css/estimates.css"), /\.es-tbl \.pj-grp td\{[^}]*color:var\(--group\)/, "a group's name in Desktop's yellow");
});

test("every status has its lane's colour, a word of the stylesheet", () => {
  const root = vars(":root");
  for (const s of STATUS_ORDER) {
    const v = /^var\((--lane-[a-z-]+)\)$/.exec(laneColor(s));
    assert.ok(v && root[v[1]], s + " -> " + laneColor(s));
  }
  assert.equal(laneColor("nothing"), "var(--lane-more)");
  assert.deepEqual(STATUS_ORDER.filter((s) => laneColor(s) === "var(--lane-more)"), ["follow_up", "closed"], "Desktop's lane “More”: the two after Completed");
  assert.equal(new Set(STATUS_ORDER.map(laneColor)).size, STATUS_ORDER.length - 1, "every other lane has its own");
});

test("a finger's page: boxes of 16 px (an iPhone zooms into a smaller one), targets of 44 px", () => {
  const html = read("project.html");
  const block = html.slice(html.indexOf("@media (pointer:coarse), (max-width:699.98px){\n        .pj-btn,"));
  assert.match(block, /\.pj input:not\(\[type=checkbox\]\)[^{]*\{font-size:16px; min-height:44px;\}/);
  assert.match(block, /\.pj-btn, \.pj-chip, button\.pj-tag, a\.pj-tag, \.pj-search\{min-height:44px;\}/, "a tag is a target when it is a button or a link: a word is a word's height");
  // a card's own words can be marked and copied: the rule for them stands after the one that keeps a long press for the menu
  const press = block.indexOf(".pj-log, .pt-row{-webkit-touch-callout:none;"), words = block.indexOf(".pt-row .pt-more, .pt-row .pt-more *{-webkit-touch-callout:default; -webkit-user-select:text; user-select:text;}");
  assert.ok(press > 0 && words > press, press + " " + words);
  assert.match(read("css/estimates.css"), /\.es-form input, \.es-form select, \.es-form textarea\{min-height:44px; font-size:16px;\}/);
});

test("the message at the foot stands on whatever is there, and the safe area is counted once", () => {
  assert.match(CSS, /bottom: calc\(18px \+ max\(var\(--dcr-foot-h, 0px\), env\(safe-area-inset-bottom\)\)\);/);
});
