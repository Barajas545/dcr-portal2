/* A project's full name, its place on the map and its client's line (DCR Desktop 2 dcrdesk/domain/project_links.py; docs/
   PORTAL-PARITY.md §2.1 H5-H7). p: a project as map/projects.js toProject gives it. Built from the project's own fields
   as they are now, never from its folder's name. Pure: nothing here logs - an address is a person's data. */

const clean = function (v) { return String(v === null || v === undefined ? "" : v).split(/\s+/).filter(Boolean).join(" "); };

/** "A000T1 - 0000 Sample St - Sampleton": each part trimmed, empty ones left out. */
export function dashJoin() {
  return Array.prototype.map.call(arguments, clean).filter(Boolean).join(" - ");
}

/** The Project Full Name: number, address, city and name. */
export function fullName(p) {
  const q = p || {};
  return dashJoin(q.internalIDNumber, q.projectAddress, q.projectCity, q.projectName);
}

/** "0000 Sample St, Sampleton, CA 93000": what Google Maps is asked for; "" without an address and a city (a state or a
    ZIP alone is no place). */
export function mapsQuery(p) {
  const q = p || {};
  const address = clean(q.projectAddress), city = clean(q.projectCity);
  if (!address && !city) return "";
  const region = [clean(q.projectState), clean(q.projectZip)].filter(Boolean).join(" ");
  return [address, city, region].filter(Boolean).join(", ");
}

/* The whole query is encoded, so "Unit #5", "Smith & Sons" or "1/2" reach Maps as typed. (encodeURIComponent leaves
   five signs as they are; Desktop 2's quote(safe="") does not.) */
const encoded = function (text) {
  return encodeURIComponent(text).replace(/[!'()*]/g, function (c) { return "%" + c.charCodeAt(0).toString(16).toUpperCase(); });
};
/** The place on the map, as DCR Desktop 2 opens it. */
export function mapsUrl(p) {
  const q = mapsQuery(p);
  return q ? "https://www.google.com/maps/search/?api=1&query=" + encoded(q) : "";
}
/** The way there (a phone's "Directions"). */
export function directionsUrl(p) {
  const q = mapsQuery(p);
  return q ? "https://www.google.com/maps/dir/?api=1&destination=" + encoded(q) : "";
}

/** The mail addresses of a field ("a@x.test; b@x.test"), each once. */
export function mailAddresses(text) {
  const seen = {};
  return String(text === null || text === undefined ? "" : text).split(/[\s,;<>]+/).filter(function (a) {
    const k = a.toLowerCase();
    if (!/^[^\s@"']+@[^\s@"']+\.[^\s@"']+$/.test(a) || seen[k]) return false;
    seen[k] = true;
    return true;
  });
}
