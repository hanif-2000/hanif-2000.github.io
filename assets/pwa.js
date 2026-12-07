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
