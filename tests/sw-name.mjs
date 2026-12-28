// The service worker's cache name, read out of site/sw.js. A publish gives it the next free number, and only two lines
// change then: the one in site/sw.js and the pin in tests/core-sw.test.mjs. Every other test asks here for "this
// number or a later one", so it says what it needs (the release its files came with) and never has to be touched.
import { readFileSync } from "node:fs";

const SW = new URL("../site/sw.js", import.meta.url);

/** The number of a worker's cache name ("dcr-portal2-v11" -> 11); throws when the line is not there as written. */
export function swVersion(source) {
  const src = source === undefined ? readFileSync(SW, "utf8") : String(source);
  const m = /^const CACHE = "dcr-portal2-v(\d+)";$/m.exec(src);
  if (!m) throw new Error('site/sw.js has no line: const CACHE = "dcr-portal2-v<number>";');
  return Number(m[1]);
}

/** The whole name. */
export function swCacheName(source) { return "dcr-portal2-v" + swVersion(source); }
