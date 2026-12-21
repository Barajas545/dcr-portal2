#!/usr/bin/env node
/* DCR Portal 2 — the local DEMO server (development only, never deployed).

     node tools/devserve.mjs            -> http://127.0.0.1:8792/

   Serves site/ as GitHub Pages would, and, in every HTML page it serves, swaps the supabase-js
   <script> for the demo stand-in (/__dev/fake-supabase.js = tools/fake/p6.js + p5a-est.js + p5a-pm.js + engine.js + pc-demo.js +
   seed.js + fake-supabase.js + push-demo.js): made-up data in the browser, no request to Supabase at all. The files in site/
   are never changed; the published site has no switch that could turn this on.

   The Files tab's OneDrive part (site/js/repo/onedrive.js LIVE, off until its go-live) is served switched ON in demo mode
   (tools/fake/p7-onedrive.js answers it: nothing reaches Microsoft); --onedrive-off serves the module as published.

   TAKEOFF_DIR=<a folder> (read at each request) serves /takeoff/ from that folder instead of site/takeoff/ - a
   candidate vendored by tools/vendor-takeoff.mjs --out into a temp folder, or a made-up page (tools/e2e-boot1.mjs);
   site/takeoff/ itself is never touched.

   Binds to 127.0.0.1 only. PORT / DCR2_DEV_PORT override the port; --no-demo serves site/ untouched
   (it would then talk to the real project: do not sign in with real accounts from here). */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const ROOT = resolve(HERE, "..");
const SITE = resolve(ROOT, "site");
const FAKE_DIR = resolve(HERE, "fake");
// p6.js and p5a-est.js first: engine.js reads their column lists when it loads (phase 6: the console relay and the
// assistants; P5a: estimates, change orders, takeoffs; p5a-pm.js after p5a-est.js: the progress chart's flags, quotes
// and money, made on top of those estimates; P5b: p5b-ledger.js after p5a-pm.js - the ledger's columns, RPCs and rows;
// p5b-books.js after it - the books' rules of bills, payments and invoices, their RPCs, books_desk and rows;
// P5c: p5c-lists.js - the office lists: leads and convert_lead, the vehicle board, marketing tasks and their prices;
// p5c-sub.js after p5b-books.js - sub_submissions, accept / reject, and the public "subform" function's stand-in;
// p5c-sales.js - the sales switch, the comps, the saved sales estimates, the materials library and sales-media;
// Part 3: p7-web.js after them - the Estimator and OneDrive upload switches, admin_set_profile and the estimator)
// Part 4: p7-onedrive.js - the OneDrive broker's stand-in and the owner's OneDrive behind it, for the Files tab;
// the Books program, release A: p8-files.js after p5b-books.js - the money files (payment_id, no version for a money
// file but "name (2)", its safe shape, money editors remove, the bill's guarded document); p8-contacts.js - contact
// pictures (contacts.picture_path, the bucket contact-pictures) and a contact's reach, for the contact card: it has no
// table list for engine.js to read when it loads, so it comes after it - its install and its seed are read only when
// fake-supabase.js makes the engine); p8-register.js after p5b-books.js and p8-files.js - the check register (void, picked
// up and cleared, spoiled blanks, a check number used once, the next number, check_register;
// release B: p8-books.js after p8-register.js - the money messages (message_templates, money_messages, the outbox's money
// kinds, the ask / tell RPCs, the renderer, the reminder PC's status and its __dev.reminderPc hook); release B part 2b:
// p8-advanced.js after p8-books.js - vendor_profiles, the four Books report functions and the money history (money_events);
// the photographer screen program, P3: p10-photo.js before engine.js - the shoot schedule (photo_team, the mirror photo_plans /
// photo_shoots, the change queue photo_changes, their RPCs and the demo DCR server that takes and applies the changes)
const FAKE_PARTS = ["p6.js", "p5a-est.js", "p5a-pm.js", "p5b-ledger.js", "p5b-books.js", "p5c-lists.js", "p5c-sub.js", "p5c-sales.js", "p7-web.js", "p7-onedrive.js", "p8-files.js", "p8-register.js", "p8-books.js", "p8-advanced.js", "p10-photo.js", "p10-photo-files.js", "engine.js", "p8-contacts.js", "pc-demo.js", "seed.js", "fake-supabase.js", "push-demo.js"];
const HOST = "127.0.0.1";
const PORT = Number(process.env.DCR2_DEV_PORT || process.env.PORT || 8792);
const DEMO = !process.argv.includes("--no-demo");
const ONEDRIVE_ON = !process.argv.includes("--onedrive-off");

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".ico": "image/x-icon",
  ".webp": "image/webp", ".txt": "text/plain; charset=utf-8", ".map": "application/json",
};

const SUPABASE_TAG = /<script\b[^>]*\bsrc=["'][^"']*@supabase\/supabase-js@[^"']*["'][^>]*>\s*<\/script>\s*/gi;
const FAKE_TAG = '<script src="/__dev/fake-supabase.js"></script>\n';

/** site/js/repo/onedrive.js as served in demo mode: its OneDrive part switched on (the demo's broker answers it). */
export function onedriveLive(src) {
  return String(src).replace(/export const LIVE = false;/, "export const LIVE = true;   // (demo server: tools/fake/p7-onedrive.js answers)");
}

/** The folder /takeoff/ is served from: TAKEOFF_DIR (a temp vendored candidate), else site/takeoff/. */
export function takeoffDir() {
  return process.env.TAKEOFF_DIR ? resolve(process.env.TAKEOFF_DIR) : resolve(SITE, "takeoff");
}

/** A path of the vendored takeoff app (site/takeoff/): served untouched, demo or not. */
export function isVendored(path) {
  return String(path).indexOf("/takeoff/") === 0;
}

/** The page as served in demo mode: the stand-in before the first script, the real library out. */
export function injectDemo(html) {
  let out = String(html).replace(SUPABASE_TAG, "");
  const at = out.search(/<script\b/i);
  const head = out.search(/<\/head>/i);
  const pos = at !== -1 && (head === -1 || at < head) ? at : head;
  if (pos === -1) return FAKE_TAG + out;
  return out.slice(0, pos) + FAKE_TAG + out.slice(pos);
}

async function fakeBundle() {
  const parts = await Promise.all(FAKE_PARTS.map((f) => readFile(join(FAKE_DIR, f), "utf8")));
  // the demo's OneDrive hashes what it is sent with the site's own quickXorHash (tools/fake/p7-onedrive.js)
  const qx = await readFile(join(SITE, "js", "quickxor.js"), "utf8");
  return "/* DCR Portal 2 demo mode: site/js/quickxor.js + tools/fake/" + FAKE_PARTS.join(" + ") + " (development only) */\n" +
    "/* ── site/js/quickxor.js ── */\n" + qx + "\n;\n" +
    parts.map((p, i) => "/* ── " + FAKE_PARTS[i] + " ── */\n" + p).join("\n;\n");
}

function send(res, status, body, type, extra) {
  res.writeHead(status, Object.assign({
    "content-type": type || "text/plain; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  }, extra || {}));
  res.end(body);
}

export function startServer(port = PORT) {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://" + HOST);
      let path = decodeURIComponent(url.pathname);
      if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "GET only");
      if (path === "/__dev/fake-supabase.js") {
        if (!DEMO) return send(res, 404, "demo mode is off");
        return send(res, 200, await fakeBundle(), TYPES[".js"]);
      }
      if (path === "/__dev/health") return send(res, 200, JSON.stringify({ ok: true, demo: DEMO }), TYPES[".json"]);
      if (path.endsWith("/")) path += "index.html";
      // /takeoff/ from TAKEOFF_DIR when set (a candidate copy), never outside it
      const base = isVendored(path) && process.env.TAKEOFF_DIR ? takeoffDir() : SITE;
      const file = isVendored(path) && process.env.TAKEOFF_DIR ? normalize(join(base, path.slice("/takeoff/".length))) : normalize(join(SITE, path));
      if (file !== base && !file.startsWith(base + sep)) return send(res, 403, "outside the site");
      let st;
      try { st = await stat(file); } catch (e) { return send(res, 404, "Not found: " + path); }
      if (st.isDirectory()) return send(res, 302, "", "text/plain", { location: path.replace(/\/?$/, "/") });
      const ext = extname(file).toLowerCase();
      let body = await readFile(file);
      // the vendored takeoff app (site/takeoff/, another program: tools/vendor-takeoff.mjs) is served as published - it
      // has no database to stand in for, and its page policy would refuse nothing of the stand-in's but it must not run there
      if (ext === ".html" && DEMO && !isVendored(path)) body = injectDemo(body.toString("utf8"));
      if (DEMO && ONEDRIVE_ON && path === "/js/repo/onedrive.js") body = onedriveLive(body.toString("utf8"));
      const extra = path === "/sw.js" ? { "service-worker-allowed": "/" } : {};
      return send(res, 200, req.method === "HEAD" ? "" : body, TYPES[ext] || "application/octet-stream", extra);
    } catch (e) {
      return send(res, 500, "devserve: " + (e && e.message));
    }
  });
  server.listen(port, HOST, () => {
    if (port) console.log("DCR Portal 2 " + (DEMO ? "DEMO (made-up data, no Supabase)" : "site (no demo)") + " at http://" + HOST + ":" + server.address().port + "/");
  });
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) startServer();
