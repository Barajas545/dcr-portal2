/* The one owner of Back on the project page (DCR Desktop 2 docs/PORTAL-PARITY.md §3.2).

   What lies over the page - a section, a line, a sheet, a viewer, a folder - is a stack of layers. Each one opened adds
   one step to the browser's history, so the phone's Back (and a swipe from the edge) closes the top one and nothing
   else, and the page itself is left only when nothing lies over it any more.

     const layer = layers.open({ name: "line", mayClose, close, words: { item: 5 } });
     layer.done();            // the layer closed itself (its ×, Esc, a save that went through)

   * mayClose() is asked before Back closes it: true, false, or a promise of one (a question). While it is asked the
     history step is there again, so a second Back never leaves the page.
   * close() takes the layer off the screen; it never touches the history.
   * words: what the address says while the layer is open. The step under it is the page without them: a link from
     outside straight into a line has the job's page under it.
   * A layer opened over another goes with it when the lower one closes.

   No other code of this page adds a step to the history (tests/pp1-layers.test.mjs reads the sources); replacing the
   address of the step one is on is everybody's (shell.js setQs keeps the step's own state).

   makeLayers(win) is the whole thing over any window, so the tests drive it without a browser. */

const KEY = "dcrLayer";

export function makeLayers(win) {
  const stack = [];
  const after = new Set();
  let moving = null;                  // a history move of ours is under way: called when its popstate comes
  let line = Promise.resolve();       // our own steps, one after the other
  let queued = 0;
  let asking = false;
  let started = false;

  function depthOf(state) {
    const n = state && Number(state[KEY]);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }
  function stateWith(depth) {
    const s = Object.assign({}, win.history.state || {});
    if (depth) s[KEY] = depth; else delete s[KEY];
    return s;
  }
  function told() { after.forEach(function (fn) { try { fn(stack.length); } catch (e) { /* the page's */ } }); }

  /** Runs fn when every step before it is done (at once when there is none). */
  function inTurn(fn) {
    if (!queued) {
      const r = fn();
      if (!r || typeof r.then !== "function") return Promise.resolve();
      queued += 1;
      line = r.then(over, over);
      return line;
    }
    queued += 1;
    line = line.then(fn).then(over, over);
    return line;
  }
  function over() { queued -= 1; }

  /** Goes n steps through the history without asking anybody; resolves when the browser is there. */
  function go(n) {
    if (!n) return null;
    return new Promise(function (resolve) {
      const timer = win.setTimeout(arrive, 1500);              // a browser that never says it arrived
      function arrive() { win.clearTimeout(timer); if (moving === arrive) moving = null; resolve(); }
      moving = arrive;
      win.history.go(n);
    });
  }
  function travel(n) { return inTurn(function () { return go(n); }); }

  function onPop(e) {
    if (moving) { moving(); return; }
    const want = depthOf(e && e.state);
    if (want >= stack.length) {
      // Forward into the step of a layer that is closed: there is nothing there to show
      if (want > stack.length) travel(stack.length - want);
      return;
    }
    if (asking) { travel(stack.length - want); return; }       // Back again while the question is open: it stays
    leave(want);
  }

  async function leave(want) {
    while (stack.length > want) {
      const top = stack[stack.length - 1];
      let ok = true;
      try { ok = top.mayClose ? top.mayClose() : true; } catch (e) { ok = true; }
      if (ok && typeof ok.then === "function") {
        asking = true;
        await travel(stack.length - want);                      // the step is there again while the person thinks
        try { ok = await ok; } catch (e) { ok = false; }
        asking = false;
        if (stack[stack.length - 1] === top) { if (ok) top.done(); else top.kept(); }
        return;
      }
      if (!ok) { top.kept(); travel(stack.length - want); return; }
      stack.pop();
      top.shut();
    }
    told();
  }

  function open(opts) {
    const o = opts || {};
    const layer = {
      name: String(o.name || "layer"),
      mayClose: typeof o.mayClose === "function" ? o.mayClose : null,
      open: true,
      stepped: false,
      shut: function () { if (!layer.open) return; layer.open = false; if (typeof o.close === "function") o.close(); },
      kept: function () { if (typeof o.kept === "function") o.kept(); },
      /** The layer closed itself: its step goes (and every layer's over it). Resolves when the history is in order. */
      done: function () {
        const at = stack.indexOf(layer);
        if (at === -1) return Promise.resolve();
        const gone = stack.splice(at);
        gone.reverse().forEach(function (l) { l.shut(); });
        return inTurn(function () { return go(-gone.filter(function (l) { return l.stepped; }).length); }).then(told);
      },
    };
    stack.push(layer);
    inTurn(function () {
      if (!layer.open) return null;
      const u = new win.URL(win.location.href);
      if (o.words) {
        // the step under the layer is the page alone
        const under = new win.URL(u.href);
        Object.keys(o.words).forEach(function (k) { under.searchParams.delete(k); u.searchParams.set(k, String(o.words[k])); });
        if (under.href !== win.location.href) win.history.replaceState(win.history.state, "", under.href);
      }
      win.history.pushState(stateWith(stack.indexOf(layer) + 1), "", u.href);
      layer.stepped = true;
      return null;
    });
    told();
    return { name: layer.name, done: layer.done, isOpen: function () { return layer.open; } };
  }

  /** Once, before anything opens: listens for Back, and after a reload over an open layer goes back to the page's own
      step first (what the address names is opened again from there, so its Back is right). */
  function start() {
    if (started) return Promise.resolve();
    started = true;
    win.addEventListener("popstate", onPop);
    const left = depthOf(win.history.state);
    if (!left) return Promise.resolve();
    const href = win.location.href;
    return travel(-left).then(function () {
      if (win.location.href !== href || depthOf(win.history.state)) win.history.replaceState(stateWith(0), "", href);
    });
  }

  return {
    start, open,
    depth: function () { return stack.length; },
    /** Resolves when no step of ours is under way any more (a page that moves through the history itself waits for it). */
    settled: function () { return queued ? line : Promise.resolve(); },
    top: function () { return stack.length ? stack[stack.length - 1].name : ""; },
    /** fn(depth) after every change: the page writes its address again. -> a way to stop */
    onChange: function (fn) { after.add(fn); return function () { after.delete(fn); }; },
  };
}

/* A page without a history (the tests' small documents): a layer is opened and closed, and nothing more. */
const PLAIN = {
  start: function () { return Promise.resolve(); },
  open: function (o) {
    let on = true;
    return { name: String((o && o.name) || "layer"), isOpen: function () { return on; },
      done: function () { if (on) { on = false; if (o && o.close) o.close(); } return Promise.resolve(); } };
  },
  depth: function () { return 0; }, settled: function () { return Promise.resolve(); }, top: function () { return ""; }, onChange: function () { return function () {}; },
};
let own = null;
function page() {
  if (own) return own;
  const w = typeof window !== "undefined" ? window : null;
  if (!w || !w.history || typeof w.history.pushState !== "function" || !w.location) return PLAIN;
  own = makeLayers(w);
  return own;
}

/** This page's layers (one owner per page). */
export const layers = {
  start: function () { return page().start(); },
  open: function (o) { return page().open(o); },
  depth: function () { return page().depth(); },
  settled: function () { return page().settled(); },
  top: function () { return page().top(); },
  onChange: function (fn) { return page().onChange(fn); },
};
