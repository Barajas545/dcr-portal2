// The sign-in check on a weak signal (js/common2.js; DCR Desktop 2 docs/PORTAL-PARITY.md §6.4): nobody waits longer than
// 2.5 seconds for it when this device has the person's last profile; the real answer, whenever it comes, still decides.
// What happens in a browser (the page opening, loading again, the address) is walked by tools/e2e-pp1.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { firstAnswer, untilAnswered, sameRights, RIGHTS_OF } from "../site/js/common2.js";
import { shapeProfile } from "../site/js/sb.js";

const read = (rel) => readFileSync(new URL("../site/" + rel, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");
const sleep = (ms, v) => new Promise((r) => setTimeout(r, ms, v));
const never = () => new Promise(() => {});
const KEPT = shapeProfile({ id: "u1", full_name: "Sam Rivera", email: "sam@example.test", role: "lead", active: true });

test("an answer in time is taken; a late one is not waited for with a kept profile; without one the page says that it waits, until it comes", async () => {
  assert.deepEqual(await firstAnswer(sleep(5, "me"), KEPT, 60), { value: "me" });
  const boom = new Error("no");
  assert.deepEqual(await firstAnswer(Promise.reject(boom), KEPT, 60), { error: boom });
  const t = Date.now();
  assert.deepEqual(await firstAnswer(never(), KEPT, 60), { late: true });
  assert.ok(Date.now() - t < 200);
  const said = [];
  assert.deepEqual(await firstAnswer(sleep(120, "me"), null, 40, (on) => said.push(on)), { value: "me" });
  assert.deepEqual(said, [true, false]);
  const quiet = [];
  await firstAnswer(sleep(5, "me"), null, 60, (on) => quiet.push(on));
  assert.deepEqual(quiet, [], "nothing is said about a normal answer");
});

test("behind the page it is asked again until somebody answers; an answer that is no is not asked again", async () => {
  let n = 0;
  const p = await untilAnswered(async () => { n += 1; if (n < 4) throw Object.assign(new TypeError("Failed to fetch"), { status: 0 }); return "me"; }, [5, 5]);
  assert.deepEqual([p, n], ["me", 4]);
  n = 0;
  await assert.rejects(untilAnswered(async () => { n += 1; throw { code: "42501", status: 403, message: "no" }; }, [5]));
  assert.equal(n, 1);
});

test("the page is loaded again only when something that decides what it shows is different: a right, the role, the account, the temporary password; never for a name or a phone number", () => {
  const same = shapeProfile({ id: "u1", full_name: "Sam R.", phone: "805-555-0101", email: "sam@example.test", role: "lead", active: true, version: 9 });
  assert.equal(sameRights(KEPT, same), true);
  for (const change of [{ role: "field" }, { active: false }, { can_see_prices: true }, { can_see_financials: true }, { can_approve_payments: true },
    { can_estimate: true }, { can_upload_onedrive: true }, { must_change_password: true }, { id: "u2" }]) {
    const row = Object.assign({ id: "u1", role: "lead", active: true }, change);
    assert.equal(sameRights(KEPT, shapeProfile(row)), false, JSON.stringify(change));
  }
  assert.equal(sameRights(null, same), false);
  // a profile kept by the version before (no Estimator switch in it) is the same person with the same rights
  const old = Object.assign({}, KEPT); delete old.can_estimate; delete old.must_change_password;
  assert.equal(sameRights(old, KEPT), true);
  // every switch the profile has is on the list
  const switches = Object.keys(KEPT).filter((k) => /^can_|^must_|^active$|^role$|^id$/.test(k)).sort();
  assert.deepEqual(RIGHTS_OF.slice().sort(), switches);
});

test("the check: 2.5 seconds; a kept profile that is turned off, the agents' or has a temporary password is never gone on with; the real answer is read behind it", () => {
  const src = code(read("js/common2.js"));
  assert.match(src, /const SIGN_IN_MS = 2500;/);
  assert.match(src, /const kept = last && last\.active && last\.role !== "agents" && \(!last\.must_change_password \|\| o\.allowMustChange\) \? last : null;/);
  assert.match(src, /const last = hasStoredSession\(\) \? cachedMe\(\) : null;/, "only while this device holds a sign-in");
  const behind = src.slice(src.indexOf("async function checkBehind("), src.indexOf("export async function requireAuth("));
  assert.match(behind, /if \(p === NOBODY\) return bounceToSignIn\(\);/);
  assert.match(behind, /if \(!p \|\| !p\.active \|\| p\.role === "agents"\) return turnedAway\(p\);/);
  assert.match(behind, /if \(!sameRights\(kept, p\)\) return location\.reload\(\);/);
  // the library every page waits for ends too
  assert.match(code(read("js/sb.js")), /setTimeout\(\(\) => resolve\(hasLibrary\(\)\), LIBRARY_MS\)/);
});
