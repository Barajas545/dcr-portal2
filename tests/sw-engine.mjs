// The portal's service worker (site/sw.js) run in a node vm, for the tests: Cache Storage in memory, clients, and a line
// to a site that answers, stalls or fails request by request, and can publish another version meanwhile.
//
//   const w = swWorld();                       one phone: its caches, its open pages, its line
//   const sw = w.start();                      a worker of site/sw.js on it (start(src) for another version's)
//   await sw.fire("install", {}); await sw.fire("activate", {});
//   w.net.offline = true;                      every request fails
//   w.net.line = (url, n) => "never";          "ok" | "never" (no answer) | "stall" (a head without its body) | "fail" |
//                                              a number (an answer after so many ms) | {status}; n = how often asked so far
//   w.net.site = (path) => text                the site's file as it is served now (default: this repository's)
//   const { responded, out } = await sw.get(url, mode, { clientId, resultingClientId });
//
// A response knows where it came from: out.from is "net" or what a test put there; out.words is its text.
import { readFileSync, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import vm from "node:vm";

const SITE = fileURLToPath(new URL("../site/", import.meta.url));
export const SW_SOURCE = readFileSync(join(SITE, "sw.js"), "utf8");

class Answer {
  constructor(words, o) {
    this.words = String(words == null ? "" : words);
    const p = o || {};
    this.status = p.status || 200;
    this.ok = this.status >= 200 && this.status < 300;
    this.type = p.type || "default";
    this.url = p.url || "";
    this.from = p.from || "made";
    this.stall = !!p.stall;
  }
  static error() { const a = new Answer("", { type: "error" }); a.ok = false; a.status = 0; return a; }
  clone() { return new Answer(this.words, this); }
  async text() { return this.words; }
  async json() { return JSON.parse(this.words); }
  get body() {
    const parts = [this.words.slice(0, 40), this.words.slice(40)].filter(Boolean);
    const stall = this.stall;
    let i = 0;
    return { getReader: () => ({ read() {
      if (stall && i >= 1) return new Promise(() => {});
      return Promise.resolve(i < parts.length ? { done: false, value: new TextEncoder().encode(parts[i++]) } : { done: true, value: undefined });
    } }) };
  }
}

export function swWorld(opts) {
  const o = opts || {};
  const scope = o.scope || "https://portal.example.test/";
  const origin = new URL(scope).origin;
  const stores = new Map();
  const pages = new Map();                 // client id -> {id, url, messages, moved}
  const net = { offline: false, calls: [], line: null, site: null };
  const keyOf = (r) => (typeof r === "string" ? r : r.url);
  const strip = (u) => { const x = new URL(u); return x.origin + x.pathname; };
  const cacheOf = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      async put(r, res) { m.set(keyOf(r), res); },
      async match(r, how) {
        const k = keyOf(r);
        if (m.has(k)) return m.get(k);
        if (how && how.ignoreSearch) { for (const [kk, v] of m) if (strip(kk) === strip(k)) return v; }
        return undefined;
      },
      async keys() { return Array.from(m.keys()).map((url) => ({ url })); },
      async delete(r) { return m.delete(keyOf(r)); },
    };
  };
  const caches = {
    async open(name) { return cacheOf(name); },
    async has(name) { return stores.has(name); },
    async keys() { return Array.from(stores.keys()); },
    async delete(name) { return stores.delete(name); },
    async match(r, how) { for (const name of stores.keys()) { const v = await cacheOf(name).match(r, how); if (v) return v; } return undefined; },
  };
  const counts = new Map();
  async function fetchNow(r, init) {
    const url = keyOf(r);
    net.calls.push(url);
    if (net.offline) throw new TypeError("Failed to fetch");
    const n = counts.get(url) || 0;
    counts.set(url, n + 1);
    let how = net.line ? net.line(url, n) : "ok";
    const cut = init && init.signal;
    const aborted = new Promise((res, rej) => { if (cut) cut.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))); });
    aborted.catch(() => {});
    if (typeof how === "number") { await Promise.race([new Promise((res) => setTimeout(res, how)), aborted]); how = "ok"; }
    if (how === "never") return aborted;
    if (how === "fail") throw new TypeError("Failed to fetch");
    const own = url.indexOf(origin) === 0;
    const path = own ? decodeURIComponent(new URL(url).pathname.slice(new URL(scope).pathname.length)) || "index.html" : url;
    let words = null;
    if (own && net.site) words = net.site(path);
    else if (own && path === "sw.js") words = SW_SOURCE;
    else if (own && existsSync(join(SITE, path)) && statSync(join(SITE, path)).isFile() && /\.(html|m?js|css|json)$/.test(path)) words = readFileSync(join(SITE, path), "utf8");
    return new Answer(words == null ? "a file" : words, { url, type: own ? "basic" : "cors", from: "net", stall: how === "stall",
      status: how && how.status ? how.status : 200 });
  }

  let ids = 0;
  /** A page being opened: its id (what a browser calls resultingClientId). */
  function page(url) {
    const id = "page-" + (++ids);
    const p = { id, url, type: "window", messages: [], moved: [], postMessage(m) { p.messages.push(m); }, navigate(u) { p.moved.push(u); return Promise.resolve(p); }, focus() { return Promise.resolve(p); } };
    pages.set(id, p);
    return p;
  }

  function start(source, how) {
    const handlers = {};
    const self = {
      location: new URL("sw.js", scope),
      registration: { scope, showNotification: async () => {}, active: how && how.replaces ? {} : null },
      clients: { claim: async () => {}, matchAll: async () => Array.from(pages.values()), get: async (id) => pages.get(id) },
      skipWaiting() {},
      addEventListener(type, fn) { handlers[type] = fn; },
    };
    const ctx = vm.createContext({ self, caches, URL, Promise, console, setTimeout, clearTimeout, AbortController, TextDecoder, Response: Answer, fetch: fetchNow });
    vm.runInContext(source || SW_SOURCE, ctx);
    async function fire(type, event) {
      const life = [];
      let answer;
      const ev = Object.assign({ waitUntil(p) { life.push(p); }, respondWith(p) { answer = p; ev.responded = true; } }, event);
      handlers[type](ev);
      const out = await answer;
      await Promise.all(life);
      await new Promise((r) => setTimeout(r, 5));     // the background cache.put
      return { responded: !!ev.responded, out };
    }
    const get = (url, mode, more) => fire("fetch", Object.assign({ request: { url, method: (more && more.method) || "GET", mode: mode || "no-cors" }, clientId: "", resultingClientId: "" }, more));
    return { ctx, self, fire, get };
  }
  return { scope, origin, stores, pages, net, caches, page, start, Answer };
}
