// P6 pages: the DCR Agents 2 console (agents-console.html: the old portal's console, its eight tab modules
// unchanged, the shell's four network points through js/console/bridge.js), My Assistant (my-assistant.html)
// and the office's Assistants page (assistant-admin.html); the home page's cards; what the service worker
// keeps ahead. The tab modules themselves are run by tests/console/*.test.mjs (the old portal's page tests,
// pointed at these files).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const site = (p) => readFileSync(new URL("../site/" + p, import.meta.url), "utf8");
const OLD = "C:/DCR/DCR Internal Website/dcr-portal/";
const MODULES = ["console-dashboard.js", "console-agents.js", "console-work.js", "console-photo.js", "console-assistants.js",
  "console-training.js", "console-people.js", "console-settings.js"];
const lf = (s) => s.replace(/\r\n/g, "\n");
/* DCR Agents 2 2.1.1 added one thing to the Agents tab that DCR Agents 1 never
   had: the "Also e-mail every message" box under the channels (rules.also_email).
   Taken out again — each piece exactly once, so a change to it shows here —
   the module is still the old portal's, byte for byte. */
const ALSO_EMAIL_2_1_1 = [
  [/\n\n  \/\* "Also e-mail every message" \(rules\.also_email, DCR Agents 2 2\.1\.1\)[\s\S]*?\n  function alsoHtml\(form, r\) \{\n[^\n]*\n[^\n]*\n  \}/, ""],
  [` On this screen, ↑ and ↓ change the order.</p>" + alsoHtml(form, r) + "</fieldset>" +`,
   ` On this screen, ↑ and ↓ change the order.</p></fieldset>" +`],
  ["\n    var out = {\n      id: text(S.agent.id), name: val(\"ae-name\").trim(),", "\n    return {\n      id: text(S.agent.id), name: val(\"ae-name\").trim(),"],
  ["\n    };\n    if (alsoOffered(form) && $(\"ae-alsoemail\")) out.rules.also_email = on(\"ae-alsoemail\");\n    return out;\n  }",
   "\n    };\n  }"],
  ["\n        if (cur.rules && \"also_email\" in cur.rules) next.rules.also_email = !!cur.rules.also_email;", ""],
];
/* DCR Agents 2 2.3.0 added one thing to the Photo & Video tab's shoot page: the History line from the PC's
   history_words (a skipped shoot brought back done says why; P5b review round 3). An older PC sends no
   history_words and the page draws the moves as before. Taken out again, the module is the old portal's. */
const HISTORY_WORDS_2_3_0 = [
  ["\n    // DCR Agents 2 2.3.0's History line, entry by entry: the moves and the entries without days (a skipped shoot brought\n" +
   "    // back done: \"brought back: its files were handed in (by Sam)\"); an older PC sends only the moves\n" +
   "    var history = (Array.isArray(s.history_words) ? s.history_words : []).map(str).filter(Boolean).map(esc);", ""],
  ["      (history.length ? '<p class=\"c-muted c-small\">History: ' + history.join(\"; \") + \"</p>\" :\n        moves.length ? '<p class=\"c-muted c-small\">Moves: '",
   "      (moves.length ? '<p class=\"c-muted c-small\">Moves: '"],
];
/* Step 2's tail of review round 10 (DCR Desktop 2 docs/PHOTO-SHOOT-EDITS.md §2.9, §18 "(round 10 tail; Agents 2 fix
   incomplete)"): the Calendar's legend names the photographer's quiet add ("No heads-up", purple) and the shoot form's
   grace box says "1 day after the date" for a window of 1, as DCR Agents 2 2.4.0's own tab. Taken out again, the module
   is the old portal's. */
const STEP2_ROUND10_TAIL = [
  [/\n  \/\* The Calendar's legend: every tone its grid paints[\s\S]*?\n    \["Skipped", "grey"\]\];/, ""],
  ["    var legend = CAL_LEGEND.map(function (x) { return chip(x[0], x[1]); }).join(\" \");",
   "    var legend = [[\"Planned\", \"blue\"], [\"Heads-up sent\", \"purple\"], [\"Done\", \"green\"], [\"Late\", \"red\"], [\"Skipped\", \"grey\"]]\n" +
   "      .map(function (x) { return chip(x[0], x[1]); }).join(\" \");"],
  ["<span id=\"cphWinWords\">' + windowWords(f.window_days) + '</span></div>", "<span>days after the date</span></div>"],
  [/\n  \/\* The grace box's words by its number[\s\S]*?\n  function windowWords\(n\) \{[^\n]*\}/, ""],
  ["\n    if (st) setHtml(\"cphWinWords\", windowWords(st.form.window_days));", ""],
];
function without(src, pieces, what) {
  for (const [from, to] of pieces) {
    const n = typeof from === "string" ? src.split(from).length - 1 : (src.match(new RegExp(from.source, "g")) || []).length;
    assert.equal(n, 1, what + " is in the module once: " + String(from).slice(0, 60));
    src = src.replace(from, to);
  }
  return src;
}
const withoutAlsoEmail = (src) => without(src, ALSO_EMAIL_2_1_1, "the 2.1.1 'Also e-mail every message' piece");
const withoutHistoryWords = (src) => without(src, HISTORY_WORDS_2_3_0, "the 2.3.0 History line piece");
const withoutStep2 = (src) => without(src, STEP2_ROUND10_TAIL, "step 2's legend and grace box piece");
/* The owner's rule of 2026-12-12: Portal 2's own files carry made-up job numbers (an A and three digits from 001 to 399,
   all but the A267 sandbox, read 500 higher; A000…, A267 and every other number as they are), so the old portal's text
   is compared with its numbers made up the same way. With them the Agents tab names the office project the DCR server picked by that
   project's own number (from the server's list) instead of one written into the page; put back, the module is the old
   portal's. */
const madeUp = (src) => src.replace(/(?<![0-9A-Za-z_#%&])([Aa])([0-9]{3})(?![0-9])/g,
  (m, a, d) => (Number(d) >= 1 && Number(d) <= 399 && Number(d) !== 267 ? a + (Number(d) + 500) : m));
const OFFICE_BY_ITS_NUMBER = [
  ["first time the pane opens; the saved project stays picked, and with\n     none saved the server's default (DCR Office) is, named by its own number. */",
   "first time the pane opens; the saved project stays picked, and with\n     none saved A574 (DCR Office) is. */"],
  ["\n      var pickedCode = picked ? text(S.rcProjMap[keep].code) : \"\";", ""],
  ["(picked ? \" \" + (pickedCode ? pickedCode + \" \" : \"\") + \"DCR Office is picked — office tasks live there.\" : \"\")",
   "(picked ? \" A574 DCR Office is picked — office tasks live there.\" : \"\")"],
];
const withoutOffice = (src) => without(src, OFFICE_BY_ITS_NUMBER, "the office project's own number piece");
/* ...and the Assistants tab's example place has the made-up 0000 house number (only 0000 addresses are written into this
   repository: tools/publish-check.mjs): the old portal's text is read with its house number made up the same way. */
const EXAMPLE_PLACE = /(placeholder="e\.g\. A568 — )[1-9][0-9]{0,5}( El Camino Real")/;
function oldExamplePlace(src) {
  assert.equal((src.match(new RegExp(EXAMPLE_PLACE.source, "g")) || []).length, 1, "the Assistants tab's example place is in the old module once");
  return src.replace(EXAMPLE_PLACE, "$10000$2");
}

test("the console's eight tab modules are the old portal's, byte for byte (BLUEPRINT 3.3.10: they port unchanged) — but for the Agents tab's 2.1.1 'Also e-mail every message' box and the Photo & Video tab's 2.3.0 History line and step 2's legend and grace box; the job numbers and the example place's house number made up and the office project named by its own number",
  { skip: !existsSync(OLD + "console-agents.js") && "the old portal's source is not on this computer" }, () => {
    for (const m of MODULES) {
      const mine = lf(site("js/console/" + m));
      const old = m === "console-agents.js" ? withoutOffice(withoutAlsoEmail(mine)) : m === "console-photo.js" ? withoutHistoryWords(withoutStep2(mine)) : mine;
      const theirs = madeUp(lf(readFileSync(OLD + m, "utf8")));
      assert.equal(old, m === "console-assistants.js" ? oldExamplePlace(theirs) : theirs, m);
    }
    for (const c of ["agents-console.css", "console-print.css"]) assert.equal(lf(site("css/" + c)), madeUp(lf(readFileSync(OLD + c, "utf8"))), c);
  });

test("the console's shell differs from the old agents-console.js only at its network points and its words", () => {
  const shell = site("js/console/shell.js");
  const code = shell.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/DCR\.api|\/api\/portal|\bEP\b/.test(code), "no old server");
  assert.equal((code.match(/bridge\(\)\./g) || []).length, 4, "status, request, read, cancel");
  assert.match(code, /var ADMIN_ONLY = "Only an Admin can manage DCR Agents 2\.";/);
  assert.match(code, /String\(profile\.role\)\.toLowerCase\(\) !== "admin"/, "Portal 2's role names");
  if (existsSync(OLD + "agents-console.js")) {
    const old = lf(readFileSync(OLD + "agents-console.js", "utf8"));
    const keep = ["function relayRpc(method, args, opts) {", "async function runJob(job) {", "function act(method, args, opts) {",
      "function applyGates() {", "function table(o) {", "function form(spec) {", "function print(html, o) {", "function parseHash(h) {",
      "function register(def) {"];
    for (const k of keep) {
      const body = (s) => { const i = s.indexOf(k); return i < 0 ? "" : s.slice(i, s.indexOf("\n  }\n", i)); };
      if (k === "async function runJob(job) {") {
        assert.equal(body(lf(shell)).replace("posted = await bridge().request(job.method, job.args);", "X").replace("The database did not take", "The portal did not take"),
          body(old).replace(`posted = await DCR.api(EP, { method: "POST", body: { method: job.method, args: job.args } });`, "X"), k);
      } else assert.equal(body(lf(shell)), body(old), k + " is the old one");
    }
  }
});

test("the console page: admin only by the shell's gate and the database's; the bridge is a module, no top-level await, the old DCR helpers from Portal 2's own", () => {
  const bridge = site("js/console/bridge.js");
  assert.match(bridge, /import \{ h, modal, confirm, alert, requireAuth, topbar \} from "\.\.\/common2\.js";/);
  assert.match(bridge, /window\.DCR = \{\s*esc: h,/);
  assert.match(bridge, /return \{ id: p\.id, displayName: p\.name, email: p\.email, role: p\.role \};/);
  assert.match(bridge, /read\(id\) \{ return call\(\(\) => repo\.get\(id\)\); \}/, "expired / lost worked out by the database (console_get)");
  assert.match(bridge, /repo\.watchMine\(me\.id,/, "Realtime on this admin's own rows");
  const repo = site("js/repo/console.js");
  assert.match(repo, /c\.rpc\("console_request", \{ p_method: String\(method \|\| ""\), p_args:/);
  assert.match(repo, /c\.rpc\("console_get", \{ p_id:/);
  assert.match(repo, /c\.rpc\("console_cancel", \{ p_id:/);
  assert.match(repo, /live\.watch\("agents_console", uid \? "admin_id=eq\." \+ uid : "", cb, \{ lost: true \}\)/);
  // a channel that drops is not live any more: the shell polls at its own pace (review fix)
  assert.match(bridge, /if \(evt\.type === "LOST"\) \{ joined = false; wake\(null\); return; \}/);
});

test("My Assistant: the old page's drawing and words, Portal 2's data; drafts and language per profile (dcr2:), every refusal in the database's words", () => {
  const js = site("js/pages/my-assistant.js");
  const code = js.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/DCR\.(api|esc|modal|confirm|getToken|requireAuth)|\/api\/portal/.test(code), "nothing of the old common.js");
  assert.match(code, /var DRAFT_KEY = "dcr2:myAssistant\.draft\.v1";/);
  assert.match(code, /var LANG_KEY = "dcr2:myAssistant\.lang\.v1";/);
  assert.match(code, /function account\(\) \{ return S\.me \? String\(S\.me\.id \|\| ""\) : ""; \}/);
  assert.match(code, /var esc = function \(v\) \{ return h\(v\); \};/);
  // the old GET and POST, one call each (M6 answers the old JSON)
  assert.match(code, /var d = await repo\.page\(\{ agenda: true \}\);/, "GET ?action=assistant&agenda=1");
  assert.match(code, /var r = await repo\.page\(\{ rev: S\.data\.rev \}\);/, "GET &rev=");
  assert.match(code, /if \(body\.op === "say"\) return repo\.say\(b\.text, b\.clientId\);\s*return repo\.op\(body\.op, b\);/, "POST {op}");
  for (const op of ["item.add", "item.update", "item.complete", "item.delete", "memory.add", "memory.delete", "prefs.set", "read"]) {
    assert.ok(code.includes('op: "' + op + '"'), op + " is sent as the old page sent it");
  }
  assert.match(code, /repo\.watchMine\(S\.me\.id,/, "Realtime on the person's own rows");
  assert.match(code, /S\.live \? LIVE_MS :/, "the poll is only the fallback while Realtime is joined");
  assert.match(code, /mountSwitch\("pushSlot"\)/, "Portal 2's phone reminders switch");
  assert.ok(!/innerHTML\s*=\s*[^;]*\+\s*(?:e|err)\.message/.test(code), "a refusal is never drawn unescaped");
  const html = site("my-assistant.html");
  assert.match(html, /<script type="module" src="js\/pages\/my-assistant\.js"><\/script>/);
  for (const id of ["maTitle", "maSub", "maBanner", "maTabs", "maToday", "maTomorrow", "maWeek", "maChat", "maSuggest", "maForm", "maText", "maSend",
    "maStatus", "maItems", "maMe", "pushSlot", "maPrivacy", "maPushLink"]) assert.ok(html.includes('id="' + id + '"'), id);
  assert.match(html, /maxlength="1500"/, "the chat box's limit is the database's");
});

test("Assistants (the office's page): admins only; the chat is read only and only with office reads on; the office's own items only", () => {
  const js = site("js/pages/assistant-admin.js");
  assert.match(js, /await requireAuth\(\{ roles: \["admin"\] \}\)/);
  assert.match(js, /repo\.officeView\(id\)/, "the database answers the chat only while the office may read it");
  assert.match(js, /if \(v\.chatHidden \|\| !v\.officeReads\) \{/);
  assert.match(js, /The office does not read /);
  assert.match(js, /office\.map\(\(i\) => itemLi\(i, !i\.done\)\)/, "only the office's own open items have Edit / Delete");
  assert.ok(!/innerHTML\s*=\s*[^;"']*\+/.test(js), "drawn with el(), never by string");
});

test("the home page: My Assistant for everyone (with its badge), DCR Agents 2 and Assistants for an admin only", () => {
  const dash = site("js/shell/dashboard.js");
  assert.match(dash, /\{ href: "my-assistant\.html", ic: "🤖", tt: "My Assistant", id: "hmMyAssistant",\s*ds: "Your day, reminders and a chat with your DCR assistant\." \},/);
  assert.match(dash, /\{ href: "agents-console\.html", ic: "🛰️", tt: "DCR Agents 2", id: "hmAgentsConsole", show: role === "admin",/);
  assert.match(dash, /\{ href: "assistant-admin\.html", ic: "🤖", tt: "Assistants", show: role === "admin",/);
  const adminSection = dash.slice(dash.indexOf('if (role === "admin" || role === "manager") {'), dash.indexOf("return sections.map"));
  assert.ok(adminSection.includes("agents-console.html") && adminSection.includes("assistant-admin.html"), "in the Admin section");
});

test("the service worker keeps My Assistant ahead (a phone page), not the admins' console (600 KB of scripts) nor Assistants", () => {
  const sw = site("sw.js");
  const shell = JSON.parse("[" + /const SHELL = \[([\s\S]*?)\];/.exec(sw)[1].replace(/\/\/[^\n]*/g, "").replace(/,\s*$/, "") + "]");
  for (const f of ["my-assistant.html", "js/pages/my-assistant.js", "js/repo/assistant.js", "js/map/assistant.js"]) assert.ok(shell.includes(f), f);
  for (const f of ["agents-console.html", "assistant-admin.html", "js/console/shell.js", "css/agents-console.css"]) assert.ok(!shell.includes(f), f);
  assert.match(sw, /const CACHE = "dcr-portal2-v12";/);         // v12: an admin's assistant reads the company's records; v11: plans for everyone with the money hidden (IM §7.1); v10: adding and removing shoots; v9: the job's place and the files icon; v8: the photo files in the Office OneDrive (v7: the photo files; v6: the shoot schedule; v5: the takeoff frame; v4: check-off notes)
});

test("Guided Assist is not built (Q21 default: dropped)", () => {
  for (const f of ["agents-console.html", "my-assistant.html", "assistant-admin.html", "dashboard.html"]) {
    assert.ok(!/assist\.html|assist-admin|Guided Assist/i.test(site(f)), f);
  }
  assert.ok(!existsSync(new URL("../site/assist.html", import.meta.url)));
  assert.ok(!/assist_sessions|dcr-assist-/.test(site("js/repo/assistant.js") + site("js/repo/console.js")));
});
