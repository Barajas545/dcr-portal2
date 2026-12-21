/* The layout must be decided BEFORE the stylesheet paints, or the app flashes
   the wrong one on every launch. A classic script, loaded blocking in the
   page's <head> just before the stylesheet (index.html) — so it runs before
   the first paint, as the inline script it used to be did. It is a file of
   its own because the portal's copy of this app (inside the portal on a phone
   or a tablet) is held to a page policy that allows no inline script at all.
   Tiny, and duplicated from resolveUiMode() in js/ui/settings.js on purpose:
   a module import cannot run this early, and the two are one line each.
   Touch unless standard was chosen. Not a module: no import, no export.
   The toolbars too (v38): floating unless they were pinned (chrome_pinned,
   default false; main.js syncChrome writes the same attribute after). The
   stylesheet floats them by this attribute, so the first paint already has
   them out of the flow: before, they stood in it until main.js had loaded,
   and the whole page jumped up by their height a moment after it showed. */
try {
  var st = JSON.parse(localStorage.getItem('ptt.settings.v1') || '{}');
  document.documentElement.dataset.ui = st.ui_mode === 'standard' ? 'standard' : 'touch';
  document.documentElement.dataset.chrome = st.chrome_pinned ? 'pinned' : 'float';
} catch (e) {
  document.documentElement.dataset.ui = 'touch';
  document.documentElement.dataset.chrome = 'float';
}

/* A page whose files are part one version, part another: an older worker's
   cache can hand a newer main.js an older copy of a module, and when main.js
   imports a name that copy does not export, the page does not link and
   nothing of the app runs -- the page stayed blank, and the portal's frame
   waited out its time and said the wrong sentence. A link error is a
   SyntaxError (Chrome, WebKit, Firefox), reported to this window before any
   line of main.js has run. Then, and only then, the page says the portal's
   own words for an older copy (Portal 2's OLD_APP). Nothing is posted to any
   window. main.js marks its first line (__pttMainStarted), so its own
   errors, and any error once the app is up, are never this; a throw of
   another kind (storage blocked) leaves the page as it was; and the listener
   is gone once the page has loaded. */
(function () {
  var WORDS = 'The takeoff app on this device is being updated. Close this and open the plan again.';
  function mixedCopy(ev) {
    if (window.__pttMainStarted || window.TakeoffApp || document.getElementById('oldAppLine')) return;
    var e = ev && ev.error;
    if (!(e ? e.name === 'SyntaxError' : /^(Uncaught )?SyntaxError\b/.test(String(ev && ev.message)))) return;
    var d = document.createElement('div');
    d.id = 'oldAppLine';
    d.setAttribute('role', 'alert');
    d.textContent = WORDS;
    var s = d.style;   // (the stylesheet may be the older copy's: styled here, property by property)
    s.position = 'fixed'; s.left = '0'; s.top = '0'; s.right = '0'; s.bottom = '0'; s.zIndex = '2147483647';
    s.display = 'flex'; s.alignItems = 'center'; s.justifyContent = 'center'; s.textAlign = 'center';
    s.padding = '24px'; s.background = '#1b1d21'; s.color = '#f2f2f2'; s.font = '18px/1.5 system-ui, sans-serif';
    (document.body || document.documentElement).appendChild(d);
  }
  window.addEventListener('error', mixedCopy);
  window.addEventListener('load', function () { window.removeEventListener('error', mixedCopy); });
})();
