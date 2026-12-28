// What the tests of the project page's sections share (tests/pp1-activity-page.test.mjs, tests/pp1-tasks-page.test.mjs): a
// small document, the demo database behind the real repo modules, a line that can lose an answer, and a live channel the
// test speaks through. Made-up people and words only.
import { readFileSync } from "node:fs";
import { makeDom } from "./console/console-page-dom.mjs";
import { freshEngine, person, clientAs, available } from "./pages-engine.mjs";

/** The long waits of the pages (a look nobody answers, the next look by itself, the names): short(ms) says how long one of
    them is here; stop() ends those that are still set, as closing the page does. */
const real = globalThis.setTimeout, set = new Set();
export const clock = { short: null, stop() { set.forEach((n) => clearTimeout(n)); set.clear(); } };
globalThis.setTimeout = (fn, ms, ...more) => {
  const is = clock.short ? clock.short(ms) ?? ms : ms, n = real(fn, is, ...more);
  if (ms >= 2000) set.add(n);
  if (is !== ms) n.unref = () => n;                          // (the test waits for this one)
  return n;
};

// no test speaks to the network: what a page asks for by itself (a place on the map) is noted here and never gets there
export const asked = [];
globalThis.fetch = (url) => { asked.push(String(url)); return Promise.reject(new TypeError("Failed to fetch")); };
// (a channel to the browser's other tabs keeps no test waiting)
globalThis.BroadcastChannel = class extends globalThis.BroadcastChannel { constructor(name) { super(name); this.unref(); } };
globalThis.Node = class { static [Symbol.hasInstance](x) { return !!x && typeof x.nodeType === "number"; } };
const kept = new Map();
globalThis.localStorage = { m: kept, getItem: (k) => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: (k) => { kept.delete(k); },
  key: (i) => Array.from(kept.keys())[i] ?? null, get length() { return kept.size; } };
const common2 = await import("../site/js/common2.js");
/** What the browser says to every page: browser("online"). */
const world = [];
export const browser = (what) => world.filter((x) => x[0] === what).forEach((x) => x[1]({ type: what }));
globalThis.window = { DCR2: common2.DCR2, innerWidth: 1280, innerHeight: 900, addEventListener(what, fn) { world.push([what, fn]); }, removeEventListener() {} };
globalThis.document = makeDom();
// (a form empties its boxes: what the small document does not do by itself)
Object.getPrototypeOf(document.createElement("form")).reset = function () { this.querySelectorAll("input, textarea, select, option").forEach((n) => { n._value = n._checked = n._selected = undefined; }); };
globalThis.getComputedStyle = () => ({ lineHeight: "21px", overflowY: "visible" });
const { useClient } = await import("../site/js/repo/_db.js");
const { clearPeople, itsMe } = await import("../site/js/repo/people.js");
const { shapeProfile } = await import("../site/js/sb.js");
const { can, seesPrices, errorText, esc } = await import("../site/js/pages/shell.js");
const { shownWords } = await import("../site/js/map/shown-words.js");
const { signedInHere } = await import("../site/js/kept.js");

export { available };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const settle = () => sleep(15);
export const PID = 268;                                   // A267, the sandbox project
export const store = kept;

/** The line between the page and the database. weak.on = (table or rpc, method) -> "lost" (done, the answer never came) |
    "down" (never got there) | an error object | { later: promise } (done, the answer comes with the promise; "lost" from it:
    it never does) | { first: promise } (it stands still before the database; "never" from it: it never gets there; "lost":
    done, the answer never comes) | "silent" (it never gets there and nothing ever says so) | undefined (it works). */
export const weak = { on: null };
const NO_ANSWER = { data: null, error: { message: "TypeError: Failed to fetch", details: "", hint: "", code: "" }, status: 0 };
function overLine(client) {
  const ask = (what, how, run) => {
    const f = weak.on ? weak.on(what, how) : undefined;
    if (f === "down") return Promise.resolve(NO_ANSWER);
    if (f === "silent") return new Promise(() => {});
    if (f === "lost") return Promise.resolve(run()).then(() => NO_ANSWER);
    if (f && f.later) return Promise.resolve(run()).then((r) => f.later.then((x) => (x === "lost" ? NO_ANSWER : r)));
    if (f && f.first) return f.first.then((x) => (x === "never" ? NO_ANSWER : Promise.resolve(run()).then((r) => (x === "lost" ? NO_ANSWER : r))));
    return f ? Promise.resolve({ data: null, error: f, status: f.status || 400 }) : Promise.resolve(run());
  };
  return Object.assign({}, client, {
    from(t) {
      const q = client.from(t), run = q.run.bind(q);
      q.then = (ok, no) => ask(t, q.m, run).then(ok, no);
      return q;
    },
    rpc: (name, args) => ask(name, "rpc", () => client.rpc(name, args)),
  });
}

/** A door in front of an answer: weak.on gives { later: door.later }; door.open() lets it through ({ first: … }: a door
    in front of the database). */
export function door() { let open; const later = new Promise((r) => { open = r; }); return { later, open }; }

export async function database() { return freshEngine(); }

/** Signs in: the repo modules ask as this person from here on. -> { me, ctx, said, live } */
export async function signIn(engine, key, more) {
  const who = await person(key);
  weak.on = null;
  clearPeople();
  signedInHere(who.id);                                       // as every page does when it opens (common2.js)
  useClient(overLine(clientAs(engine, who.id)));
  const me = shapeProfile(engine.rows.profiles.find((p) => p.id === who.id));
  itsMe(me);                                                  // (as pages/shell.js boot does)
  const said = [], calls = [], hears = [];
  const live = {
    views: [], states: {}, seers: new Set(),
    watch(table, filter, cb) { const h = { table, filter, cb }; hears.push(h); Promise.resolve().then(() => cb({ type: "SUBSCRIBED" })); return () => { hears.splice(hears.indexOf(h), 1); }; },
    presence(view, o) { live.views.push([view, o && o.editing]); }, onPresence(cb) { live.seers.add(cb); cb(live.states); return () => live.seers.delete(cb); },
    show(states) { live.states = states; live.seers.forEach((f) => f(states)); },
    /** what the database's channel says about one row, as it stands now */
    tell(table, type, id) { const row = engine.rows[table].find((r) => r.id === id); hears.slice().filter((h) => h.table === table).forEach((h) => h.cb({ type, table, new: type === "DELETE" ? null : { ...row }, old: { id } })); },
    hears,
  };
  const prices = seesPrices(me);
  const ctx = { pid: PID, me, prices, canLog: can(me, "activity"), project: { id: PID, number: "A267", name: "Sandbox" }, live, esc, errorText,
    words: (s) => shownWords(s, prices), confirm: async () => true, dots: () => calls.push("dots"), poke: (w) => calls.push("poke " + w), announce: () => calls.push("announce"),
    toast: (text, o) => { const t = { text, kind: typeof o === "string" ? o : o && o.kind, action: o && o.action }; said.push(t); return t; } };
  return { me, ctx: Object.assign(ctx, more || {}), said, calls, live };
}

/* ── a whole page ──────────────────────────────────────────────────────── */
let opened = 0;
/** Opens a page of the site as this person (signIn's), as a visit does: its own HTML and its own module, started anew.
    here.url is its address, as the page writes it. Its live channel never joins. ready(): what is waited for. */
export const here = { url: null };
export async function openPage(html, module, query, who, ready) {
  const text = readFileSync(new URL("../site/" + html, import.meta.url), "utf8");
  document.body.innerHTML = /<body[^>]*>([\s\S]*)<\/body>/.exec(text)[1].replace(/<script[\s\S]*?<\/script>/g, "");
  document.title = "";
  document.readyState = "complete";
  document.listeners = {};                                    // (the page before this one listens no more)
  here.url = new URL("http://127.0.0.1/" + html + (query || ""));
  const to = (u) => { here.url = new URL(String(u), here.url); };
  globalThis.location = { get href() { return here.url.href; }, get search() { return here.url.search; }, get pathname() { return here.url.pathname; }, origin: "http://127.0.0.1",
    replace: to, assign: to, reload() {} };
  globalThis.history = { state: null, replaceState(s, t, u) { if (u) to(u); }, pushState(s, t, u) { if (u) to(u); }, back() {} };
  globalThis.supabase = { createClient: () => ({ channel: () => { const ch = { on: () => ch, subscribe: () => ch }; return ch; }, removeChannel() {} }) };
  Object.assign(window, { location, scrollX: 0, scrollY: 0, scrollTo() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) });
  Object.assign(common2.DCR2, { requireAuth: async () => who.me, topbar: () => null, profile: who.me });
  await import("../site/js/pages/" + module + "?visit=" + ++opened);
  await until(ready, 5000);
  await settle();
}
const every = globalThis.setInterval;
globalThis.setInterval = (...a) => { const n = every(...a); n.unref(); return n; };         // (a page's own pulse keeps no test waiting)

/* ── the hands ─────────────────────────────────────────────────────────── */
export const $ = (sel) => document.querySelector(sel);
export const $$ = (sel) => document.querySelectorAll(sel);
export function place() { document.body.innerHTML = '<div id="here"></div>'; return $("#here"); }
export function type(sel, words) { const n = $(sel); n.value = words; document._dispatch(n, { type: "input" }); return n; }
export function change(sel, v) { const n = $(sel); n.value = v; document._dispatch(n, { type: "input" }); document._dispatch(n, { type: "change" }); return n; }
export const menu = () => $$(".mn .mn-i").map((n) => n.querySelector(".mn-l").textContent);
export function pick(label) { const n = $$(".mn .mn-i").find((b) => b.querySelector(".mn-l").textContent.includes(label)); if (!n) throw new Error("no line “" + label + "” in " + JSON.stringify(menu())); n.click(); }
export const modal = () => { const h = $("#dcrModalHost"); return h && h.classList.contains("open") ? h : null; };
export function answer(words) { const m = modal(), b = m && m.querySelectorAll("button").find((n) => n.textContent === words); if (!b) throw new Error("no button “" + words + "” in " + (m ? m.textContent : "no dialog")); b.click(); }
export async function until(f, ms) { const end = Date.now() + (ms || 2000); for (;;) { const v = f(); if (v) return v; if (Date.now() > end) throw new Error("waited for " + f); await sleep(5); } }
