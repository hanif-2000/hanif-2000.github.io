/* Cookie-free visit counter for hanif-2000.github.io, reported to the LightCode analytics
   dashboard. Sends the page path, referring site, utm tags, screen size, language and time
   zone, then how long the page was visible and how far it was scrolled. No cookies, no
   storage of IPs, and nothing at all when Do Not Track / Global Privacy Control is on, when the
   browser reports automation (navigator.webdriver), or in the owner's ?notrack browsers. */
(function () {
  var ENDPOINT = 'https://lightcode.in/api/track';
  try {
    if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl) return;
    if (!/(^|\.)hanif-2000\.github\.io$/.test(location.hostname)) return; // not on local previews
    // Certain non-visitors only: a browser that reports automation software, or the owner's own
    // browser opted out by opening any page with ?notrack (undo with ?notrack=off).
    if (navigator.webdriver === true) return;
    var optedOut = false;
    try {
      var nq = new URLSearchParams(location.search);
      if (nq.has('notrack')) {
        if (nq.get('notrack') === 'off') localStorage.removeItem('hm_notrack');
        else localStorage.setItem('hm_notrack', '1');
      }
      optedOut = localStorage.getItem('hm_notrack') === '1';
    } catch (e) { /* storage blocked: count the visit as usual */ }
    if (optedOut) return;
  } catch (e) { return; }

  function send(body) {
    body.site = 'portfolio';
    var data = JSON.stringify(body);
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, new Blob([data], { type: 'text/plain' }))) return;
      fetch(ENDPOINT, { method: 'POST', body: data, keepalive: true, mode: 'no-cors' }).catch(function () {});
    } catch (e) { /* never break the page */ }
  }

  var vid = (function () {
    var a = new Uint8Array(12), s = '';
    try { crypto.getRandomValues(a); } catch (e) { for (var i = 0; i < 12; i++) a[i] = Math.floor(Math.random() * 256); }
    for (var j = 0; j < a.length; j++) s += (a[j] % 36).toString(36);
    return s + Date.now().toString(36);
  })();
  var tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}

  var q = new URLSearchParams(location.search);
  send({
    path: location.pathname,
    ref: document.referrer,
    utm_source: q.get('utm_source') || q.get('ref') || '',
    utm_medium: q.get('utm_medium') || '',
    utm_campaign: q.get('utm_campaign') || '',
    vid: vid,
    screen: screen.width + 'x' + screen.height,
    lang: navigator.language || '',
    tz: tz
  });

  // Visible time on the page and deepest scroll, reported when the tab is hidden or closed
  // (the latest report wins).
  var visibleMs = 0, since = document.visibilityState === 'visible' ? Date.now() : null, depth = 0;
  addEventListener('scroll', function () {
    var h = document.documentElement.scrollHeight - innerHeight;
    var p = h <= 0 ? 100 : Math.round((scrollY / h) * 100);
    if (p > depth) depth = Math.min(100, p);
  }, { passive: true });
  function leave() {
    var ms = visibleMs + (since !== null ? Date.now() - since : 0);
    send({ type: 'leave', vid: vid, ms: ms, scroll: depth });
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') {
      if (since !== null) { visibleMs += Date.now() - since; since = null; }
      leave();
    } else if (since === null) since = Date.now();
  });
  addEventListener('pagehide', leave);
  // Heartbeat: Safari on iOS often drops the report sent as the page closes, which left real
  // visits at 0 seconds. While the page is visible, time and scroll are also sent at 15 s, 30 s,
  // 60 s and then every minute, for up to 10 minutes; the server keeps the latest report.
  var nextBeat = 15000;
  setInterval(function () {
    if (since === null || nextBeat > 600000) return;
    var ms = visibleMs + (Date.now() - since);
    if (ms < nextBeat) return;
    nextBeat = ms < 60000 ? nextBeat * 2 : nextBeat + 60000;
    leave();
  }, 5000);

  // Clicks on links that leave the site (store, GitHub, npm, Upwork, email…) and [data-track] elements.
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('a,button,[data-track]') : null;
    if (!el) return;
    var named = el.closest('[data-track]');
    var name = named ? named.getAttribute('data-track') : '';
    var href = el.tagName === 'A' ? el.href : '';
    var outbound = false;
    try { outbound = !!href && (/^(mailto|tel):/.test(href) || new URL(href).host !== location.host); } catch (e2) {}
    if (!name && !outbound) return;
    send({ type: 'event', name: name || 'outbound', target: outbound ? href : '', path: location.pathname });
  }, true);
})();
