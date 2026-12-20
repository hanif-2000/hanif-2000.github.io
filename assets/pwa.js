/* Registers the service worker (/sw.js) so the site can be installed and opened offline. */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js').catch(function () {});
  });
}

/* "Install app" button in the footer. Shown only where installing is possible and the site is not
   already running as an app: browsers that fire beforeinstallprompt (Chrome, Edge, Android) get the
   browser's own install dialog; iPhone and iPad have no such dialog, so the button shows how to do it. */
(function () {
  var btn = document.getElementById('installBtn');
  var hint = document.getElementById('installHint');
  if (!btn) return;
  var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  if (standalone) return;
  var deferred = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    btn.hidden = false;
  });
  window.addEventListener('appinstalled', function () {
    deferred = null;
    btn.hidden = true;
    if (hint) hint.hidden = true;
  });
  var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) btn.hidden = false;
  btn.addEventListener('click', function () {
    if (deferred) {
      var e = deferred;
      deferred = null;
      e.prompt();
      e.userChoice.then(function (choice) { if (choice && choice.outcome === 'accepted') btn.hidden = true; else deferred = e; }, function () {});
    } else if (ios && hint) {
      hint.hidden = !hint.hidden;
    }
  });
})();

/* "A new version is available" bar. sw.js carries a version that changes with every deploy
   (scripts/build_i18n.py), so the page reads it once after loading and again later; when it has
   changed, the bar offers a refresh. The page is never reloaded on its own. */
(function () {
  var bar = document.getElementById('updateBar');
  var go = document.getElementById('updateGo');
  var close = document.getElementById('updateClose');
  if (!bar || !go || !close || !window.fetch) return;
  var opened = Date.now(), last = 0, mine = null, seen = null, busy = false;
  function check() {
    var now = Date.now();
    if (busy || document.visibilityState !== 'visible' || (mine !== null && now - last < 60000)) return;
    busy = true;
    last = now;
    fetch('/sw.js', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.text() : ''; })
      .then(function (text) {
        var m = /const VERSION = '([0-9a-f]+)'/.exec(text);
        if (!m) return;
        if (mine === null) { mine = m[1]; return; }
        // a page opened moments ago is not nagged about a deploy that raced it
        if (m[1] !== mine && m[1] !== seen && now - opened > 30000) { seen = m[1]; bar.hidden = false; }
      })
      .catch(function () {})
      .then(function () { busy = false; });
  }
  go.addEventListener('click', function () { location.reload(); });
  close.addEventListener('click', function () { bar.hidden = true; });
  window.addEventListener('load', check);
  document.addEventListener('visibilitychange', check);
  setInterval(check, 300000);
})();
